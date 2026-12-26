// Supplemental after capture. The older check-status verifier assumes
// success of a search implies success of both selectors. Retain the frozen
// collector and check each phase independently, including incomplete pairs.
import { readFileSync, writeFileSync } from "node:fs";
import { deepStrictEqual as eq, ok } from "node:assert";
import { createHash } from "node:crypto";
const bytes = name => readFileSync(new URL(name,import.meta.url));
const read = name => JSON.parse(bytes(name+".json"));
const hash = data => createHash("sha256").update(data).digest("hex");
const log=read("search-status"), plan=read("protocol"), fresh=read("results"), labels=read("labels-frozen");
const stages=read("capture-status");
eq(log.protocol_sha256,hash(bytes("protocol.json")));
eq(log.automatic_retries,0);
eq(log.runs.map(r=>r.task),plan.tasks.map(t=>t.task));
const local=process.argv.includes("--receipts");
const failed=local ? [] : read("incomplete");
for(const [i,r] of log.runs.entries()){
  const t=fresh.tasks.find(x=>x.task===r.task);
  eq(r.attempt,1);
  eq(r.counts.search,1);
  eq(stages[i].stage,r.stage);
  eq(stages[i].counts,r.counts);
  eq(stages[i].accepted,!!t);
  if(t){
    eq(r.stage,"finish");
    eq(r.search_ok,true);
    eq(r.digest,t.capture_sha256);
    eq(r.digest,labels.receipts[r.task]);
    eq(r.counts,t.counts);
    continue;
  }
  const problem=fresh.failed.find(x=>x.task===r.task);
  eq(labels.receipts[r.task],undefined);
  eq(problem.stage,r.stage);
  eq(problem.code,stages[i].code);
  if(local){
    const data=bytes("../../progress/review-evidence-p38/live/"+r.task+"/receipt.json");
    eq(hash(data),r.digest);
    const capture=JSON.parse(data);
    const selector=capture.selectors[stages[i].policy];
    const status=r.search_ok?(selector?.extra?.result?.status??selector?.result?.status):capture.searchClient.status;
    failed.push({task:r.task,stage:r.stage,policy:stages[i].policy,status,digest:r.digest,
      returned:capture.searchClient.results?.length??null,code:problem.code});
  }
  const one=failed.find(x=>x.task===r.task);
  eq([one.stage,one.digest,one.code,one.policy],[r.stage,r.digest,problem.code,stages[i].policy]);
  if(r.stage==="search") eq([r.search_ok,r.status,r.counts.selector],[false,one.status,0]);
  else if(r.stage==="selector") ok(r.search_ok && r.counts.selector>=1 && one.returned>0);
}
eq(failed.map(f=>f.task),fresh.failed.map(f=>f.task));
if(local)writeFileSync(new URL("incomplete.json",import.meta.url),JSON.stringify(failed,null,2)+"\n");
console.log("Attempts",log.runs.length,"paired",fresh.tasks.length,"incomplete",failed.map(x=>[x.task,x.stage,x.status]));
