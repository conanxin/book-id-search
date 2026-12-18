/** Post-screen tests only, using native search receipts, no network or label changes. */
import {deepStrictEqual as eq,ok} from "node:assert";
import {writeFileSync,readFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {read,hash,dir,plan,out,services} from "./baseline.js";
const {tasks}=read("experiments/book-review-quality-v31/results.json");
function batch(n:number) {
  const task="P32-B"+n;
  const bytes=readFileSync(read(out+"history.json").p32[task]);
  eq(hash(bytes),tasks.find((t:any)=>t.task===task).capture_sha256);
  return JSON.parse(bytes.toString());
}
const api=await services();
const r=batch(3),target=r.selectors.P32.response.sources[8];
eq(target.id,"W9");
const cases=[];
for(const version of ["P32","P33"] as const) {
  for(const [author,mask] of [[r.catalog.author,false],["鲁迅著",false],["鲁迅著",true]] as [string,boolean][]){
    const raw=structuredClone(r.searchClient);
    const item=raw.results.find((v:any)=>v.url===target.url);
    eq(item.excerpt.split("鲁迅").length,2);
    if(mask)item.excerpt=item.excerpt.replace("鲁迅","某人");
    const ids:string[]=[];
    await api[version]({isEnabled:()=>true,getCatalogDocument:async()=>({...r.catalog,author,isbn:""}),
      search:async()=>raw,provider:async m=>{
        ids.push(...JSON.parse(m[1].content).candidateIds);
        return {ok:true,model:"fixture",content:'{"sourceIds":[],"insufficientEvidence":true}'};
      }}).research(r.catalog.id,{scope:plan.scope,question:plan.question});
    if(version==="P32") eq(ids,author==="鲁迅著"&&!mask?["W9"]:[]);
    else if (author==="鲁迅著") eq(ids,[]);
    else ok(ids.includes("W6")&&ids.includes("W10")&&!ids.includes("W9"));
    cases.push({version,author,mask,ids});
  }
}
const pairs=[];
const old="../../"+out+"baseline/book-web-review-duplicates.ts";
const before=await import(old),after=await import("../../apps/api/src/ai/book-web-review-duplicates.js");
for(const [n,keys] of [[3,[2,4,8]],[4,[4,7,8]],[8,[3,8,9]]] as [number,number[]][]){
  const cards=batch(n).selectors.P32.response.sources;
  const order=keys.map(i=>"W"+i);
  for (const ids of [order,[...order].reverse()]) {
    const previous=before.distinctReviewIds(ids,cards);
    const now=after.distinctReviewIds(ids,cards);
    const other=n===3?[]:[n===4?"W7":"W3"];
    eq(now,ids.filter(id=>other.includes(id)||id===ids.find(i=>!other.includes(i))));
    pairs.push({task:"P32-B"+n,ids,previous,now});
  }
}
const report={task_id:plan.task_id,task:"P32-B3",id:"W9",cases,pairs};
const path=dir+"postcheck.json";
if(process.argv[2]==="--record")writeFileSync(path,JSON.stringify(report,null,2)+"\n",{flag:"wx"});
else eq(read(path),report);
console.log(JSON.stringify(report));
