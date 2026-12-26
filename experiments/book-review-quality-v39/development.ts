/** P39 development only. Preserve raw searches, labels, and matching prior receipts.
 * A changed selector message needs a new response, never a simulated selection. */
import { deepStrictEqual as eq, ok } from "node:assert";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { chatCompletion, isAiEnabled, resolveMiniMaxConfig } from "../../apps/api/src/ai/minimax.js";
import { createBookWebSourceReader, BookWebSourceError } from "../../apps/api/src/ai/book-web-source.js";
import { excerptCheck } from "../../apps/web/src/library/bookWebSourceOverlap.js";
import { dir, out, hash, read, services, plan } from "./baseline.js";

async function main() {
  const collect = process.argv[2] === "collect";
  const api = await services();
  const root = out+"development/";
  const paths=read(out+"history.json").p39;
  const runs = read(out+"live/launcher-receipt.json").runs;
  eq(runs.length,plan.tasks.length);
  const used = runs.reduce((sum:number,r:any) => sum + (r.receipt ? read(r.receipt).counts.selector : 4),0);
  if(collect) mkdirSync(root);
  const config = collect ? resolveMiniMaxConfig() : undefined;
  if(collect) ok(config && isAiEnabled());
  const reader=createBookWebSourceReader();
  const prior="experiments/book-review-quality-v38/";
  const old=read(prior+"results.json").tasks;
  const oldPages=[
    ...read(prior+"page-audit.json").map((p:any)=>({...p,folder:"pages"})),
    ...read(prior+"alternatives.json").rows.flatMap((r:any)=>r.pages.filter((p:any)=>!p.reused).map((p:any)=>({...p,task:r.task,folder:"alternative-reads"}))),
    ...read(prior+"manual-leads.json").rows.map((p:any)=>({...p,folder:"manual-leads"}))
  ];
  const rows=[];
  let calls=0,pages=0;
  for(const task of plan.development_tasks as string[]){
    const history=old.find((t:any)=>t.task===task);
    const bytes=readFileSync(paths[task]);
    eq(hash(bytes),history.capture_sha256);
    const raw=JSON.parse(bytes.toString());
    const before=raw.selectors.P39;
    const oldCalls=[before,before.extra].filter(x=>x?.digest);
    const requests:any[]=[];
    const response=await api.P40({
      isEnabled:()=>true,getCatalogDocument:async()=>raw.catalog,
      search:async messages=>{
        eq(hash(JSON.stringify(messages)) !== raw.searchHash, plan.changed_search_tasks.includes(task));
        return structuredClone(raw.searchClient);
      },
      provider:async(messages,options)=>{
        const digest=hash(JSON.stringify(messages));
        const ids=JSON.parse(messages[1].content).candidateIds;
        const cached=oldCalls.find(x=>x.digest===digest);
        const path=root+task+"-call"+requests.length+".json";
        ok(requests.length<2 && ids.length>0);
        if(!cached) {
          ok(++calls+used<=plan.budgets.selection_requests_max);
          if(collect && config) {
            let result;
            try {
              const r=await chatCompletion(messages,{...options,config});
              result=r.ok?{ok:true,content:r.content}:{ok:false,status:r.status};
            } catch {result={ok:false,status:502};}
            writeFileSync(path,JSON.stringify({digest,result,model:config.model}),{mode:0o600,flag:"wx"});
          }
        }
        const receipt=cached||read(path);
        eq(receipt.digest,digest);
        let proposed=null;
        if(receipt.result?.ok) try {
          const x=JSON.parse(receipt.result.content).sourceIds;
          if(Array.isArray(x)&&x.every(i=>/^W[0-9]+$/.test(i))) proposed=x;
        } catch { /* retain invalid proposals as missing */ }
        requests.push({digest,model:cached?raw.model:receipt.model,proposed,ids,reused:!!cached,ok:!!receipt.result?.ok});
        return receipt.result;
      }
    }).research(raw.catalog.id,{scope:plan.scope,question:plan.question});
    if(!collect)writeFileSync(out+task+"-for-ui.json",JSON.stringify(response),{mode:0o600});
    const strip=(all:any[])=>all.map(({reviewPassage,...s})=>s);
    eq(strip(response.sources),strip(before.response.sources));
    const previous=before.response.citedSourceIds as string[],selected=response.citedSourceIds;
    eq(previous,history.P39.final);
    ok(selected.every(id=>requests.some(c=>c.ids.includes(id)&&c.proposed?.includes(id))));
    const audit=[];
    for(const id of new Set([...previous,...selected])){
      const source=response.sources.find(s=>s.id===id)!;
      const previousPage=oldPages.find((p:any)=>p.task===task&&p.id===id);
      const key=task+"-"+id+".json";
      const file=previousPage?resolve(paths[task],"../../..",previousPage.folder,key):root+key;
      if(!previousPage){
        ok(++pages<=32);
        if(collect){
          const sourceToken=reader.issueToken(raw.catalog.id,source);
          let data;
          try {
            ok(sourceToken);
            const {snapshotToken:_,...page}=await reader.read(raw.catalog.id,{sourceToken});
            data={page};
          } catch(e) { data={error:e instanceof BookWebSourceError?e.code:"NO_READABLE_SOURCE"}; }
          writeFileSync(file,JSON.stringify(data),{flag:"wx",mode:0o600});
        }
      }
      const body=readFileSync(file);
      if(previousPage) eq(hash(body),previousPage.receipt_sha256);
      const {page,error}=JSON.parse(body.toString());
      if(page) eq([page.bookId,page.sourceId,page.requestedUrl],[raw.catalog.id,id,source.url]);
      audit.push({id,url:source.url,reused:!!previousPage,...(previousPage?{priorFolder:previousPage.folder}:{}),receipt_sha256:hash(body),
        label:history.rows.find((x:any)=>x.id===id).label,
        ...(page?{correspondence:excerptCheck(source,page),chars:page.text.length,text_sha256:hash(page.text)}:{error})});
    }
    rows.push({task,original:history.capture_sha256,previous,selected,
      alternatives:response.reviewAlternativeIds??[],copies:response.reviewCopies??[],candidates:requests.flatMap(x=>x.ids),model:requests,status:response.source,audit});
  }
  const report={task_id:plan.task_id,calls,pages,rows};
  if(collect) writeFileSync(dir+"development.json",JSON.stringify(report,null,2)+"\n",{flag:"wx"});
  else eq(report,read(dir+"development.json"));
  console.log("Verified changed calls and newly read pages",calls,pages);
}
main().catch((err)=>{console.error("DEVELOPMENT_CHECK_INCOMPLETE", err?.code);process.exitCode=1;});
