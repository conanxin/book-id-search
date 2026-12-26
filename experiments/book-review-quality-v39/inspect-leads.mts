/** Targeted manual leads after scoring. No model calls or trial credit.
 * Cover every still-unread consensus-positive card in the fresh sample. */
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { ok,deepStrictEqual as eq } from "node:assert";
import { createBookWebSourceReader,BookWebSourceError } from "../../apps/api/src/ai/book-web-source.js";
import { excerptCheck } from "../../apps/web/src/library/bookWebSourceOverlap.js";
import { read,hash,dir,out,plan } from "./baseline.js";

const collect=process.argv[2]==="--collect";
ok(collect || process.argv[2]==="--receipts");
const fresh=read(dir+"results.json").tasks;
const earlier=[...read(dir+"page-audit.json"),...read(dir+"alternatives.json").rows.flatMap((r:any)=>r.pages.map((page:any)=>({...page,task:r.task})))];
const seen=new Set(earlier.map((r:any)=>r.url));
const requests=fresh.flatMap((t:any)=>t.rows.filter((r:any)=>r.label==="yes" &&
  !earlier.some(x=>x.task===t.task && x.id===r.id)).map((r:any)=>({task:t.task,id:r.id})));
const dirLocal=out+"manual-leads/";
if(collect)mkdirSync(dirLocal,{recursive:true});
const reader=createBookWebSourceReader(),rows:any[]=[];
ok(requests.length+read(dir+"page-audit.json").length+read(dir+"development.json").pages+read(dir+"alternatives.json").requested<=plan.budgets.page_read_attempts_max);
async function visit({task,id}:{task:string;id:string}){
  const raw=readFileSync(out+"live/"+task+"/receipt.json");
  eq(hash(raw),fresh.find((t:any)=>t.task===task).capture_sha256);
  const result=JSON.parse(raw.toString()).selectors.P40.response;
  const source=result.sources.find((s:any)=>s.id===id);
  ok(!result.citedSourceIds.includes(id) && !seen.has(source.url));seen.add(source.url);
  const f=dirLocal+task+"-"+id+".json";
  if(collect && !existsSync(f)){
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
if(collect)writeFileSync(dir+"manual-leads.json",JSON.stringify(report,null,2)+"\n");
else eq(report,read(dir+"manual-leads.json"));
console.log(rows.map(r=>[r.task,r.id,r.state]));
