/** Supplemental post-freeze check on earlier captures only. No HTTP or model calls. */
import {createHash} from "node:crypto";
import {readFileSync,writeFileSync,existsSync} from "node:fs";
import {resolve} from "node:path";
import {deepStrictEqual as eq} from "node:assert";
import {excerptCheck} from "../../apps/web/src/library/bookWebSourceOverlap.js";
const read=(f:string)=>JSON.parse(readFileSync(f,'utf8'));
const hash=(b:Buffer|string)=>createHash("sha256").update(b).digest("hex");
const paths=read('progress/review-evidence-p30/history.json');
const report={attempts:0,texts:0,priorMatches:0,locked:[] as any[]};
for(let n=18;n<=29;n++){
  const base="experiments/book-review-quality-v"+(n-1)+"/";
  const inputs=read(base+"results.json").tasks;
  if(!existsSync(base+"page-audit.json"))continue;
  for(const item of read(base+"page-audit.json")){
    report.attempts++;
    if(!item.chars)continue;
    const file=paths['p'+n][item.task];
    const raw=readFileSync(file);
    eq(hash(raw),inputs.find((x:any)=>x.task===item.task).capture_sha256);
    const c=JSON.parse(raw.toString()).selectors['P'+n].response.sources.find((x:any)=>x.id===item.id);
    eq(c.url,item.url);
    const filePage=resolve(file,"../../../pages",item.task+"-"+item.id+".json");
    const bytes=readFileSync(filePage);
    eq(hash(bytes),item.receipt_sha256);
    const page=JSON.parse(bytes.toString()).page;
    eq(hash(page.text),item.text_sha256);
    report.texts++;
    if(item.correspondence==="match")report.priorMatches++;
    if(excerptCheck(c,page)==="locked"){
      report.locked.push({task:item.task,id:item.id,previous:item.correspondence,text_sha256:item.text_sha256});
    }
  }
}
const out="experiments/book-review-quality-v29/locked-pages.json";
if(process.argv[2]==="--record")writeFileSync(out,JSON.stringify(report,null,2)+"\n",{flag:"wx"});
else if(existsSync(out))eq(report,read(out));
console.log(report);
