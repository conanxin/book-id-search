/** Known regressions. Synthetic proposals here never count as new recommendations. */
import { excerptCheck } from "../../apps/web/src/library/bookWebSourceOverlap.js";
import { readFileSync, writeFileSync } from "node:fs";
import { deepStrictEqual as eq } from "node:assert";
import { dir, out, read, plan, hash, services } from "./baseline.js";

async function main() {
  const api=await services(process.argv[2]);
  const paths=read(out+"history.json");
  const prior=read("experiments/book-review-quality-v16/results.json").tasks;
  const cases=[
    {"id":"long-writer","task":"P17-B2","reply":["W3"],"before":[],"expected":["W3"]},
    {"id":"surname","task":"P17-B2","reply":["W7"],"before":[],"expected":["W7"]},
    {"id":"guide","task":"P17-B3","reply":["W4"],"before":["W4"],"expected":[]},
    {"id":"listing","task":"P17-B3","reply":["W12"],"before":["W12"],"expected":[]},
    {"id":"criticism","task":"P17-B3","reply":["W9"],"before":["W9"],"expected":["W9"]},
  ];
  const checks=[];
  for (const c of cases) {
    const bytes=readFileSync(paths.p17[c.task]),raw=JSON.parse(bytes.toString());
    const capture_sha256=hash(bytes);
    eq(capture_sha256,prior.find((t:any)=>t.task===c.task).capture_sha256);
    const catalog={...raw.catalog};
    const decisions:any={};
    for (const version of ["P17","P18"] as const) {
      let candidates:string[]=[];
      const response=await api[version]({
        getCatalogDocument:async()=>catalog,isEnabled:()=>true,
        search:async()=>structuredClone(raw.searchClient),
        provider:async messages=>{
          candidates=JSON.parse(messages[1].content).candidateIds;
          return {ok:true,model:"fixture",content:JSON.stringify({sourceIds:c.reply,insufficientEvidence:false})};
        },
      }).research(catalog.id,{scope:plan.scope,question:plan.question});
      eq(response.sources.map(s=>s.url),raw.selectors.P17.response.sources.map((s:any)=>s.url));
      decisions[version]={candidates,final:response.citedSourceIds};
    }
    eq(decisions.P17.final,c.before);
    eq(decisions.P18.final,c.expected);
    eq(decisions.P18.candidates.includes(c.reply[0]),c.expected.length>0);
    checks.push({...c,capture_sha256,...decisions});
  }
  const pageAudit=read("experiments/book-review-quality-v16/page-audit.json");
  const intro=pageAudit.find((x:any)=>x.task==="P17-B6" && x.id==="W5");
  const receipt=paths.p17[intro.task];
  const bytes=readFileSync(receipt.split("/live/")[0]+"/pages/P17-B6-W5.json");
  eq(hash(bytes),intro.receipt_sha256);
  const source=read(receipt).selectors.P17.response.sources.find((x:any)=>x.id===intro.id);
  const {page}=JSON.parse(bytes.toString());
  eq(page.requestedUrl,source.url);
  eq(intro.correspondence,"absent");
  eq(excerptCheck(source,page),"intro");
  console.log("Verified P17-B6 W5 introduction");
  writeFileSync(dir+"challenge.json",JSON.stringify(checks,null,2)+"\n");
  console.log("Verified",checks.length,"development cases");
}
main().catch(error=>{console.error(error);process.exitCode=1;});
