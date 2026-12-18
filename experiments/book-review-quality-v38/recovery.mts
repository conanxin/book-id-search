/** Archived positive and rejection probes. No live retry on a refusal.
 * Only --collect calls the selector on the successful rediscovery dataset. */
import {readFileSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {deepStrictEqual as eq,ok} from "node:assert";
import {dir,hash,out,read,plan,services} from "./baseline.js";
import {chatCompletion} from "../../apps/api/src/ai/minimax.js";
import {excerptCheck} from "../../apps/web/src/library/bookWebSourceOverlap.js";
const api=await services();
const root=resolve(read(out+"history.json").p38["P38-B1"],"../../..");
const prior=dir+"../book-review-quality-v37/";
function verified(path:string,digest:string) {
  const bytes=readFileSync(resolve(root,path));
  eq(hash(bytes),digest);
  return JSON.parse(bytes.toString());
}
const diagnostic=read(dir+"reproduced.json");
const rejected=verified("live/P38-B2/receipt.json",read(prior+"search-status.json").runs.find((x:any)=>x.task==="P38-B2").digest);
let calls=0;
const manual=await api.P39({isEnabled:()=>true,getCatalogDocument:async()=>rejected.catalog,
  search:async()=>structuredClone(rejected.searchClient),provider:async messages=>{
    eq(++calls,1);
    eq(hash(JSON.stringify(messages)),diagnostic.digest);
    return {ok:false,status:diagnostic.status,error:"fixture"};
  }}).research(rejected.catalog.id,{scope:plan.scope,question:plan.question});
eq(manual.manualReviewIds,diagnostic.ids);
eq(manual.citedSourceIds,[]);
eq(manual.source,"unselected_sources");
const task="P37-B4";
const rediscovery=read(prior+"rediscovery.json").rows.find((r:any)=>r.task===task);
const archived=verified(task+"-rediscovery.json",rediscovery.digest);
const book=read(dir+"../book-review-quality-v36/protocol.json").tasks[3].expected_catalog;
const leads=read(prior+"manual-leads.json").rows.filter((row:any)=>row.task===task && row.state==="match");
const collect=process.argv.includes("--collect");
const trace:any[]=[], saved=out+"recovery-selector.json";
const response=await api.P39({isEnabled:()=>true,getCatalogDocument:async()=>book,
  search:async()=>structuredClone(archived.search),provider:async(messages,options)=>{
    ok(trace.length<plan.budgets.recovery_selection_max);
    const ids=JSON.parse(messages[1].content).candidateIds,digest=hash(JSON.stringify(messages));
    if(!trace.length)eq(ids,leads.map((x:any)=>x.id));
    const row=collect?{ids,digest,result:await chatCompletion(messages,options)}:read(saved)[trace.length];
    eq([row.ids,row.digest],[ids,digest]);
    trace.push(row);
    return row.result;
  }}).research(book.id,{scope:plan.scope,question:plan.question});
if(collect)writeFileSync(saved,JSON.stringify(trace),{mode:0o600,flag:"wx"});
const matched=leads.map((r:any)=>{
  const s=response.sources.find(s=>s.id===r.id)!;
  eq(hash(JSON.stringify([s.title,s.excerpt])),r.card);
  const {page}=verified("manual-leads/"+task+"-"+r.id+".json",r.receipt_sha256);
  eq(page.requestedUrl,s.url);
  eq(hash(page.text),r.digest);
  eq(excerptCheck(s,page),"match");
  return {id:r.id,card:r.card,digest:r.digest,chars:page.text.length};
});
const report={task_id:plan.task_id,rejection:{task:"P38-B2",offline_calls:calls,manual:manual.manualReviewIds,selected:manual.citedSourceIds},
 recovery:{task,archive:rediscovery.digest,prior:rediscovery.selected,matched,requests:trace.map(x=>({ids:x.ids,digest:x.digest,status:x.result.ok?"ok":x.result.status})),
 selected:response.citedSourceIds,source:response.source}};
if(collect)writeFileSync(dir+"recovery.json",JSON.stringify(report,null,2)+"\n",{flag:"wx"});
else eq(report,read(dir+"recovery.json"));
console.log(report.recovery.selected,manual.manualReviewIds);
