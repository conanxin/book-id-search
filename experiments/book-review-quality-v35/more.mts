/** Offline reader regression: replay the real single-citation decision against
 * the same public cards. This diagnostic does not change the paired score. */
import {deepStrictEqual as eq} from "node:assert";
import {readFileSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {dir,hash,out,plan,read,services} from "./baseline.js";
import {excerptCheck} from "../../apps/web/src/library/bookWebSourceOverlap.js";
const path=read(out+"history.json"), task="P34-B6";
const old=read("experiments/book-review-quality-v33/results.json").tasks.find((t:any)=>t.task===task);
const bytes=readFileSync(path.p34[task]);
eq(hash(bytes),old.capture_sha256);
const r=JSON.parse(bytes.toString());
const prior=read("experiments/book-review-quality-v34/development.json").rows.find((t:any)=>t.task===task);
const saved=read(resolve(path.p35["P35-B1"],"../../../development/"+task+"-call0.json"));
eq(saved.digest,prior.model[0].digest);
const api=await services();
const page=await api.P36({isEnabled:()=>true,getCatalogDocument:async()=>r.catalog,
  search:async messages=>{eq(hash(JSON.stringify(messages)),r.searchHash);return structuredClone(r.searchClient);},
  provider:async messages=>{eq(hash(JSON.stringify(messages)),saved.digest);return saved.result;}
}).research(r.catalog.id,{question:plan.question,scope:plan.scope});
eq(page.citedSourceIds,["W7"]);
eq(page.reviewAlternativeIds,["W2"]);
const state=[];
for(const id of ["W7","W2"]){
  const body=readFileSync(resolve(path.p34[task],"../../../pages/"+task+"-"+id+".json"));
  const meta=prior.audit.find((p:any)=>p.id===id);
  eq(hash(body),meta.receipt_sha256);
  const source=page.sources.find(s=>s.id===id)!;
  const text=JSON.parse(body.toString()).page;
  eq([text.bookId,text.sourceId,text.requestedUrl],[page.bookId,id,source.url]);
  eq(excerptCheck(source,text),"match");
  state.push({id,label:meta.label,match:true,receipt_sha256:meta.receipt_sha256});
}
const record={task_id:plan.task_id,task,digest:saved.digest,selected:page.citedSourceIds,choices:page.reviewAlternativeIds,state};
const name=dir+"more.json";
if(process.argv[2]==="--record")writeFileSync(name,JSON.stringify(record,null,2)+"\n",{flag:"wx"});
else eq(read(name),record);
writeFileSync(out+task+"-for-ui.json",JSON.stringify(page),{mode:0o600});
console.log(task,page.citedSourceIds,page.reviewAlternativeIds,"matching pages, no new calls");
