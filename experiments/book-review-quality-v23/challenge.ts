/** The isolated single-card fixture does not count as a change to a nonempty batch. */
import {readFileSync,writeFileSync} from "node:fs";
import {deepStrictEqual as eq,ok} from "node:assert";
import {dir,out,hash,plan,read,services} from "./baseline.js";

async function main() {
  const api=await services(process.argv[2]);
  const paths=read(out+"history.json").p23;
  const previous="experiments/book-review-quality-v22/";
  const trials=read(previous+"results.json").tasks;
  const checks=[];
  for (const [i,c] of read(previous+"next-cases.json").entries()) {
    const bytes=readFileSync(paths[c.task]), raw=JSON.parse(bytes.toString());
    const capture_sha256=hash(bytes);
    const prior=trials.find((t:any)=>t.task===c.task);
    eq(capture_sha256,prior.capture_sha256);
    const source=prior.rows.find((r:any)=>r.id===c.id);
    ok(!source.P23.eligible);
    const card=raw.searchClient.results.find((r:any)=>r.url===source.url);
    ok(card);
    async function run(version:"P23"|"P24",alone:boolean) {
      let candidates:string[]=[];
      const response=await api[version]({
        isEnabled:()=>true,getCatalogDocument:async()=>raw.catalog,
        search:async()=>structuredClone(alone?{...raw.searchClient,results:[card]}:raw.searchClient),
        provider:async messages=>{
          candidates=JSON.parse(messages[1].content).candidateIds;
          return {ok:true,model:"fixture",content:JSON.stringify({sourceIds:[alone?"W1":c.id],insufficientEvidence:false})};
        },
      }).research(raw.catalog.id,{scope:plan.scope,question:plan.question});
      eq(response.sources.map(s=>s.url),alone?[source.url]:raw.selectors.P23.response.sources.map((s:any)=>s.url));
      return {candidates,final:response.citedSourceIds};
    }
    const P23=await run("P23",false),P24=await run("P24",false);
    const single=await run("P24",true);
    eq(P23.candidates,prior.P23.candidates);
    if(P23.candidates.length) eq(P24,P23);
    eq(P24.final,!P23.candidates.length&&c.expected?[c.id]:[],c.task+c.id);
    eq(single.candidates,c.expected?["W1"]:[],c.task+c.id);
    eq(single.final,single.candidates);
    checks.push({id:plan.controls[i],task:c.task,source:c.id,expected:c.expected,alone:single.final,capture_sha256,P23,P24});
  }
  eq(checks.map(x=>x.id),plan.controls);
  writeFileSync(dir+"challenge.json",JSON.stringify(checks,null,2)+"\n");
  console.log("Verified",checks.length,"batch and isolated controls");
}
main().catch(e=>{console.error(e);process.exitCode=1;});
