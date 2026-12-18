import {createBookWebSourceReader} from "../../apps/api/src/ai/book-web-source.js";
import {dir,out,hash,read,plan} from "./baseline.js";
import {deepStrictEqual as eq} from "node:assert";
import {readFileSync,writeFileSync} from "node:fs";
import {excerptCheck} from "../../apps/web/src/library/bookWebSourceOverlap.js";
import {resolve} from "node:path";
const path=resolve(read(out+"history.json").p38["P38-B1"],"../..");
const prior=read(dir+"../book-review-quality-v37/search-status.json");
const rows=[];
for (const [b,i] of [[4,10],[4,3],[2,10],[2,12],[6,1],[8,3],[3,6],[5,2]]){
 const task="P38-B"+b,id="W"+i;
 const bytes=readFileSync(resolve(path,task,"receipt.json"));
 eq(hash(bytes),prior.runs.find((r:any)=>r.task===task).digest);
 const r=JSON.parse(bytes.toString()),s=r.selectors.P38.response.sources[i-1];
 eq(s.id,id);
 const row:any={task,id,url:s.url,input_sha256:hash(JSON.stringify([s.title,s.excerpt]))};
 rows.push(row);
 const file=out+"page-"+b+"-"+i+".json";
 if(b===2&&i===12){row.state="BOOK_SOURCE_TIMEOUT";continue;}
 const raw=read(file),body=Buffer.from(raw.body,"base64");
 row.body_sha256=hash(body);
 const reader=createBookWebSourceReader({fetchPage:async()=>({...raw,body})});
 try{
   const page=await reader.read(r.catalog.id,{sourceToken:reader.issueToken(r.catalog.id,s)!});
   Object.assign(row,{state:excerptCheck(s,page),chars:page.text.length,digest:hash(page.text)});
 }catch(e){row.state=(e as {code:string}).code;}
}
const value={task_id:plan.task_id,scope:"Pre-trial diagnostic only, one public fetch per URL, no additional live requests on replay",rows};
if(process.argv.includes("--record"))writeFileSync(dir+"reader-diagnostics.json",JSON.stringify(value,null,2)+"\n");
else eq(value,read(dir+"reader-diagnostics.json"));
console.log(rows.map(r=>[r.task,r.id,r.state]));
