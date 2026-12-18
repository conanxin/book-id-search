// Post-trial checks only. Keep each fresh comparison separate from all later replays.
import {readFileSync} from "node:fs";
import {deepStrictEqual as eq, ok} from "node:assert";

const read = (stage, name) => JSON.parse(readFileSync(new URL(
  "../book-review-quality-v" + (stage-1) + "/" + name + ".json", import.meta.url)));
const seen = new Set(), failed = [], stages = [];
const count = {complete:0, positions:0, yes:0, empty:0, missedEmpty:0, missedOther:0, eligibleYes:0};
const fresh = new Map();
for (let n=18; n<=25; ++n) {
  const [prev, next] = ["P"+(n-1), "P"+n];
  const protocol = read(n,"protocol"), results = read(n,"results"), pages = read(n,"page-summary");
  eq(protocol.tasks.length,8);
  eq([...results.tasks,...results.failed].map(t=>t.task).sort(),protocol.tasks.map(t=>t.task).sort());
  for (const t of protocol.tasks) {
    ok(t.query && !seen.has(t.query));
    seen.add(t.query);
  }
  failed.push(...results.failed.map(t=>t.task));
  eq(pages[prev],pages[next]);
  eq(pages.screen,false);
  for (const t of results.tasks) {
    eq(t[prev].candidates,t[next].candidates);
    eq(t[prev].final,t[next].final);
    const row = pages.tasks.find(x=>x.task===t.task);
    eq(row[prev].independent.length,row[next].independent.length);
    const empty = t[next].candidates.length === 0;
    count.complete++;
    if (empty) count.empty++;
    count.positions += t.rows.length;
    for (const r of t.rows) {
      if (n===25) fresh.set(t.task+"/"+r.id,r);
      if (r.label !== "yes") continue;
      count.yes++;
      if (r[next].eligible) count.eligibleYes++;
      else if (empty) count.missedEmpty++;
      else count.missedOther++;
    }
  }
  stages.push({stage:n, completed:results.tasks.length, distinct:pages[next].distinct, books:pages[next].books});
}
eq(failed,["P22-B6"]);
eq(seen.size,64);
eq(count.yes,count.eligibleYes+count.missedEmpty+count.missedOther);
const cases = read(25,"next-cases");
const keys = new Set();
for(const c of cases) {
  const key = c.task+"/"+c.id;
  ok(!keys.has(key) && fresh.has(key) && c.note.trim());
  keys.add(key);
  const r = fresh.get(key);
  eq(r.label,c.label);
}
console.log({stages,count,failed,controls:keys.size});
const ablations = read(25,"single-controls");
eq(ablations.map(t=>t.task),read(25,"results").tasks.map(t=>t.task));
for(const t of ablations){
  eq(t.runs.map(r=>r.primary),t.strict);
  for(const r of t.runs){
    eq(r.consistent,true);
    eq(r.originalIds,r.added?[r.primary,r.added]:[r.primary]);
  }
}
const dev=read(25,"development"),overlap=read(25,"development-overlap");
const totals = {base:0,withExtra:0,coveredBefore:0,coveredAfter:0,two:0};
for(const t of dev.rows){
  const r=overlap.find(r=>r.task===t.task);
  const before=r.ids.filter(id=>t.previous.includes(id)).length;
  totals.base+=before;
  totals.withExtra+=r.distinct;
  totals.coveredBefore+=Number(before>0);
  totals.coveredAfter+=Number(r.distinct>0);
  totals.two+=Number(r.distinct>=2);
}
console.log("Independent positive development reads",totals);
