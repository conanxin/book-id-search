/** Secondary diagnostic only: remove all but one original strict hit.
 * Keep card order and report the original IDs. Never count a synthetic
 * acceptance as a model choice, or a snippet match as a new page read. */
import {deepStrictEqual as eq,ok} from "node:assert";
import {readFileSync,writeFileSync} from "node:fs";
import {dir,read,out,hash,plan,services} from "./baseline.js";
import {assessBookReviewCandidate} from "../../apps/api/src/ai/book-web-review-candidate.js";
import {recoverReviewIds,singleReviewArticle} from "../../apps/api/src/ai/book-web-review-recovery.js";
import {independentReviewPair} from "../../apps/api/src/ai/book-web-review-duplicates.js";

async function main(){
  const result=read(dir+"results.json"), rows=[];
  const api=await services();
  for(const t of result.tasks){
    const bytes=readFileSync(out+"live/"+t.task+"/receipt.json");
    eq(hash(bytes),t.capture_sha256);
    const rec=JSON.parse(bytes.toString());
    const cards=rec.selectors.P25.response.sources;
    const strict:any[]=[],reserve:any[]=[];
    for(const c of cards) {
      const raw=rec.searchClient.results.find((x:any)=>x.url===c.url);
      const cut={title:raw.title.trim().replace(/\s+/g," ").length>c.title.length, excerpt:raw.excerpt.trim().length>c.excerpt.length};
      const x=assessBookReviewCandidate(c,rec.catalog,cut);
      if(x.eligible) strict.push(c);
      else if(!x.genre.nonReviewTextSeen && x.edition.isbnText!=="mixed" && !cut.title && singleReviewArticle(c)) reserve.push(c);
    }
    const runs=[];
    for(const primary of strict){
      const ids=recoverReviewIds(reserve.filter(c=>independentReviewPair(primary,c)),rec.catalog);
      const added=ids[0]??null;
      const removed=new Set(strict.filter(c=>c!==primary).map(c=>c.url));
      // Keep precisely the originally visible texts; do not promote a 13th hit
      // or extend a clipped snippet when the total character budget is freed.
      const filtered=cards.filter((x:any)=>!removed.has(x.url)).map((c:any)=>{
        const raw=rec.searchClient.results.find((x:any)=>x.url===c.url);
        return {...raw,excerpt:c.excerpt};
      });
      const res=await api.P25({
        getCatalogDocument:async()=>rec.catalog,isEnabled:()=>true,
        search:async()=>({...structuredClone(rec.searchClient),results:filtered}),
        provider:async m=>{
          const sourceIds=JSON.parse(m[1].content).candidateIds;
          return {ok:true,model:"fixture",content:JSON.stringify({sourceIds,insufficientEvidence:false})};
        },
      }).research(rec.catalog.id,{scope:plan.scope,question:plan.question});
      const originalIds=res.citedSourceIds.map(id=>{
        const url=res.sources.find(s=>s.id===id)!.url;
        return cards.find((c:any)=>c.url===url)?.id;
      });
      const first=originalIds[0];
      ok(first && originalIds.every(Boolean));
      runs.push({primary:primary.id,added,originalIds,consistent:JSON.stringify(originalIds)===JSON.stringify(added?[primary.id,added]:[primary.id])});
    }
    rows.push({task:t.task,strict:strict.map(c=>c.id),runs});
  }
  writeFileSync(dir+"single-controls.json",JSON.stringify(rows,null,2)+"\n");
  console.log(JSON.stringify(rows));
}
main().catch(e=>{console.error(e);process.exitCode=1;});
