// Summarize request outcomes without publishing private receipts. A missing
// search is never represented by empty candidates, and never retried here.
import {readFileSync,writeFileSync} from "node:fs";
import {deepStrictEqual as eq,ok} from "node:assert";
import {createHash} from "node:crypto";
const bytes=name=>readFileSync(new URL(name,import.meta.url));
const read=name=>JSON.parse(bytes(name));
const plan=read("protocol.json"), digest=data=>createHash("sha256").update(data).digest("hex");
const here="../../progress/review-evidence-p40/live/";
const load = process.argv[2]==="--receipts";
const log=load ? read(here+"launcher-receipt.json") : read("search-status.json");
eq(log.task_id,plan.task_id);
eq(log.protocol_sha256,digest(bytes("protocol.json")));
eq(log.automatic_retries,0);
eq(log.runs.map(t=>t.task),plan.tasks.map(t=>t.task));
const runs=log.runs.map(t=>{
  if(!load) return t;
  eq(t.attempt,1);
  const {task,attempt,started_at,finished_at}=t;
  const raw=bytes(here+task+"/receipt.json"), rec=JSON.parse(raw);
  eq(rec.protocol_sha256,log.protocol_sha256);
  eq(rec.head,log.capture_commit);
  eq(rec.task,task);
  if(t.receipt) eq(digest(raw),t.receipt_sha256);
  const {stage,counts}=t.checkpoint;
  eq(counts.search,1);
  return {task,attempt,stage,started_at,finished_at,counts,digest:digest(raw),
    search_ok:rec.searchClient.ok,...(t.error_code?{status:rec.searchClient.status,code:t.error_code}:{})};
});
for(const r of runs) {
  eq(r.attempt,1);
  ok(r.finished_at >= r.started_at);
  if(!r.search_ok) {
    eq(r.stage,"search");
    eq(r.counts.selector,0);
  }
}
if(load) writeFileSync(new URL("search-status.json",import.meta.url),JSON.stringify({
  task_id:log.task_id,protocol_sha256:log.protocol_sha256,capture_commit:log.capture_commit,
  automatic_retries:log.automatic_retries,runs},null,2)+"\n");
else {
  const fresh=read("results.json"),votes=read("labels-frozen.json");
  for(const r of runs){
    const f=fresh.tasks.find(x=>x.task===r.task);
    if(r.search_ok && r.stage==="finish") {
      eq(r.digest,f.capture_sha256);
      eq(r.digest,votes.receipts[r.task]);
      eq(r.counts,f.counts);
    } else {
      eq(f,undefined);
      eq(votes.receipts[r.task],undefined);
      const failed=fresh.failed.find(x=>x.task===r.task);
      eq([failed.stage,failed.counts,failed.code],[r.stage,r.counts,r.code]);
    }
  }
}
console.log("Search attempts",runs.length,"unavailable",runs.filter(r=>!r.search_ok).map(r=>[r.task,r.status]));
