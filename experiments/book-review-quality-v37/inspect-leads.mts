/** Targeted manual leads after scoring. No model calls or trial credit.
 * Check the two newspaper copies and new discovery hits excluded by screening. */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { ok,deepStrictEqual as eq } from "node:assert";
import { createBookWebSourceReader,BookWebSourceError } from "../../apps/api/src/ai/book-web-source.js";
import { excerptCheck } from "../../apps/web/src/library/bookWebSourceOverlap.js";
import { read,hash,dir,out,plan } from "./baseline.js";

const collect=process.argv[2]==="--collect";
ok(collect || process.argv[2]==="--receipts");
const actions: [string,string[]][]=[
  ["P37-B5",["W4","W5"]],["P37-B4",["W1","W2","W3","W8","W11"]],["P37-B2",["W3","W9","W10"]],
];
const dirLocal=out+"manual-leads/";
if(collect)mkdirSync(dirLocal);
const reader=createBookWebSourceReader(),rows:any[]=[];
const requests=actions.flatMap(([task,ids])=>ids.map(id=>({task,id})));
const earlier=read(dir+"rediscovery.json").rows;
const seen=new Set([...read(dir+"page-audit.json"),...read(dir+"alternatives.json").rows.flatMap((x:any)=>x.pages)].map((x:any)=>x.url));
ok(requests.length+seen.size<=plan.budgets.page_read_attempts_max);
async function visit({task,id}:{task:string;id:string}){
  const old=task==="P37-B5";
  const path=old?read(out+"history.json").p37[task]:out+task+"-rediscovery.json";
  const raw=readFileSync(path);
  const data=JSON.parse(raw.toString());
  const expected=old?read(dir+"../book-review-quality-v36/results.json").tasks.find((t:any)=>t.task===task).capture_sha256:
    earlier.find((r:any)=>r.task===task).digest;
  eq(hash(raw),expected);
  const result=old?data.selectors.P37.response:data.response;
  const source=result.sources.find((s:any)=>s.id===id);
  ok(!result.citedSourceIds.includes(id) && !seen.has(source.url));seen.add(source.url);
  const f=dirLocal+task+"-"+id+".json";
  if(collect){
    const sourceToken=reader.issueToken(result.bookId,source);
    let info;
    try{
      ok(sourceToken);
      const {snapshotToken:_,...page}=await reader.read(result.bookId,{sourceToken});
      info={page};
    }catch(err){info={error:err instanceof BookWebSourceError?err.code:"NO_READABLE_SOURCE"};}
    writeFileSync(f,JSON.stringify(info),{flag:"wx",mode:0o600});
  }
  const local=readFileSync(f);
  const {page,error}=JSON.parse(local.toString());
  const row={task,id,url:source.url,receipt_sha256:hash(local),card:hash(JSON.stringify([source.title,source.excerpt]))};
  if(!page)return {...row,state:error};
  eq([page.bookId,page.sourceId,page.requestedUrl],[result.bookId,id,source.url]);
  return {...row,state:excerptCheck(source,page),chars:page.text.length,digest:hash(page.text)};
}
for(let i=0;i<requests.length;i+=3)rows.push(...await Promise.all(requests.slice(i,i+3).map(visit)));
const report={task_id:plan.task_id,scope:"Separate post-trial manual checks only",rows};
if(collect)writeFileSync(dir+"manual-leads.json",JSON.stringify(report,null,2)+"\n",{flag:"wx"});
else eq(report,read(dir+"manual-leads.json"));
console.log(rows.map(r=>[r.task,r.id,r.state]));
