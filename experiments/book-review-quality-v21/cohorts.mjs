/** Post-hoc description of five frozen paired trials. Do not combine their
 * readers, relabel rows or substitute a later replay for a fresh decision. */
import {readFileSync} from "node:fs";
import {deepStrictEqual as eq, ok} from "node:assert";

const seen = new Set();
const rows = [];
const stages = [];
// Keep later decisions in distinct fields, never in the paired comparison.
const replay = new Map();
for (const stage of [19,20,21,22]) {
  const file = new URL("../book-review-quality-v"+(stage-1)+"/replay.json", import.meta.url);
  for (const task of JSON.parse(readFileSync(file)).changed) replay.set(task.task, {stage, task});
}
for (const n of [18, 19, 20, 21, 22]) {
  const load = name => JSON.parse(readFileSync(new URL(
    "../book-review-quality-v" + (n-1) + "/" + name + ".json", import.meta.url)));
  const [base, next] = ["P"+(n-1), "P"+n];
  const protocol = load("protocol"), results = load("results"), pages = load("page-summary");
  const diag = load("diagnostics");
  eq(results.failed, []);
  eq(results.tasks.length, 8);
  if (n<22) eq(pages[base], pages[next]);
  for (const task of results.tasks) {
    if (n<22) eq(task[base].candidates, task[next].candidates);
    if (n<22) eq(task[base].final, task[next].final);
    const later = replay.get(task.task);
    if (later) {
      ok(later.stage>n);
      eq(later.task.capture_sha256, task.capture_sha256);
      eq(later.task.rows.map(r=>[r.id,r.label,r.input_sha256]), task.rows.map(r=>[r.id,r.label,r.input_sha256]));
    }
    const ids = diag.tasks.find(t=>t.task===task.task).missed;
    const missing = new Map(Object.entries(ids).flatMap(([why,list])=>list.map(id=>[id,why])));
    const {query,expected_catalog:book} = protocol.tasks.find(t=>t.task===task.task);
    ok(!seen.has(query)); seen.add(query);
    for (const row of task.rows) {
      eq(missing.has(row.id), row.label==="yes" && !row[next].eligible);
      rows.push({task:task.task, title:query, id:row.id, stage:n, label:row.label,
        dotted:book.author.split(/[;；]/u)[0].includes("·"), short:[...query].length===2,
        replayEligible:later ? later.task["P"+later.stage].candidates.includes(row.id) : row[next].eligible,
        baseline:row[base].eligible, eligible:row[next].eligible, selected:row[next].selected, missed:missing.get(row.id)});
    }
  }
  stages.push({stage:n,baseline:pages[base],coverage:pages[next]});
}
function summary(positions) {
  const positives = positions.filter(r=>r.label==="yes");
  const missed = positives.filter(r=>r.missed);
  const reasons = {};
  for (const r of missed) reasons[r.missed]=(reasons[r.missed]??0)+1;
  return {titles:new Set(positions.map(r=>r.title)).size, positions:positions.length,
    provisional:positives.length, baseline_positive:positives.filter(r=>r.baseline).length, eligible_positive:positives.filter(r=>r.eligible).length,
    p22_replay_positive:positives.filter(r=>r.replayEligible).length,
    selected_positive:positives.filter(r=>r.selected).length, missing:missed.length, reasons};
}
const groups = {all:summary(rows)};
for (const {stage} of stages) groups["P"+stage]=summary(rows.filter(r=>r.stage===stage));
for (const dotted of [true,false]) for (const short of [true,false]) {
  groups[(dotted?"dotted":"other")+(short?"_two":"_longer")]=summary(rows.filter(r=>r.dotted===dotted && r.short===short));
}
const result = {stages,groups};
const cases = JSON.parse(readFileSync(new URL("next-cases.json",import.meta.url)));
for (const c of cases) {
  const r = rows.find(r=>r.task===c.task && r.id===c.id);
  eq(r.label,c.expected?"yes":"no");
  eq(r.eligible,c.eligible ?? false);
}
if (process.argv[2]==="--print") console.log(JSON.stringify(result,null,2));
else {
  eq(result,JSON.parse(readFileSync(new URL("cohorts.json",import.meta.url))));
  console.log("40 unique titles, paired candidates, selections and coverage verified.",groups.all);
}
