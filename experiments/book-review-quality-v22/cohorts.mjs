/** Post-hoc description of six frozen paired trials. Do not combine their
 * readers, relabel rows or substitute a later replay for a fresh decision. */
import {readFileSync} from "node:fs";
import {deepStrictEqual as eq, ok} from "node:assert";

const seen = new Set();
const rows = [];
const stages = [];
// Keep later decisions in distinct fields, never in the paired comparison.
const replay = new Map();
for (const stage of [19,20,21,22,23]) {
  const file = new URL("../book-review-quality-v"+(stage-1)+"/replay.json", import.meta.url);
  for (const task of JSON.parse(readFileSync(file)).changed) replay.set(task.task, {stage, task});
}
for (const n of [18, 19, 20, 21, 22, 23]) {
  const load = name => JSON.parse(readFileSync(new URL(
    "../book-review-quality-v" + (n-1) + "/" + name + ".json", import.meta.url)));
  const [base, next] = ["P"+(n-1), "P"+n];
  const protocol = load("protocol"), results = load("results"), pages = load("page-summary");
  const diag = load("diagnostics");
  eq(protocol.tasks.length,8);
  const attempts = [...results.failed,...results.tasks].map(t=>t.task).sort();
  eq(attempts,protocol.tasks.map(t=>t.task).sort());
  for (const t of protocol.tasks) {ok(!seen.has(t.query));seen.add(t.query);}
  if(results.failed.length) eq(pages.screen,false);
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

    for (const row of task.rows) {
      eq(missing.has(row.id), row.label==="yes" && !row[next].eligible);
      rows.push({task:task.task, title:query, id:row.id, stage:n, label:row.label,
        dotted:book.author.split(/[;；]/u)[0].includes("·"), short:[...query].length===2,
        replayEligible:later ? later.task["P"+later.stage].candidates.includes(row.id) : row[next].eligible,
        baseline:row[base].eligible, eligible:row[next].eligible, selected:row[next].selected, missed:missing.get(row.id)});
    }
  }
  stages.push({stage:n,complete:results.tasks.length,failed:results.failed.map(x=>x.task),
    changedCandidates:results.tasks.filter(t=>JSON.stringify(t[base].candidates)!==JSON.stringify(t[next].candidates)).length,
    changedFinal:results.tasks.filter(t=>JSON.stringify(t[base].final)!==JSON.stringify(t[next].final)).length,
    baseline:pages[base],coverage:pages[next]});
}
function summary(positions) {
  const positives = positions.filter(r=>r.label==="yes");
  const missed = positives.filter(r=>r.missed);
  const reasons = {};
  for (const r of missed) reasons[r.missed]=(reasons[r.missed]??0)+1;
  return {titles:new Set(positions.map(r=>r.title)).size, positions:positions.length,
    provisional:positives.length, baseline_positive:positives.filter(r=>r.baseline).length, eligible_positive:positives.filter(r=>r.eligible).length,
    p23_replay_positive:positives.filter(r=>r.replayEligible).length,
    selected_positive:positives.filter(r=>r.selected).length, missing:missed.length, reasons};
}
const groups = {all:summary(rows)};
for (const {stage} of stages) groups["P"+stage]=summary(rows.filter(r=>r.stage===stage));
for (const dotted of [true,false]) for (const short of [true,false]) {
  groups[(dotted?"dotted":"other")+(short?"_two":"_longer")]=summary(rows.filter(r=>r.dotted===dotted && r.short===short));
}
// Retrospective ablations always compare against the current candidate gate.
const probes=JSON.parse(readFileSync(new URL("retrospective.json",import.meta.url)));
eq(probes.length,rows.length);
const ablation={};
for (const [i,p] of probes.entries()) {
  const r=rows[i];
  eq([p.task,p.id,p.base],[r.task,r.id,r.replayEligible]);
  ok(!p.base || !p.modes.length);
  if (p.modes.length) ok(p.modes.includes("both"));
  if (p.task.startsWith("P23-") && p.modes.includes("author")) {
    const original=JSON.parse(readFileSync(new URL("author-sensitivity.json",import.meta.url))).added;
    ok(original.some(x=>x.task===p.task && x.id===p.id && x.label===r.label));
  }
}
for (const [name,subset] of [["all",rows],["current",rows.filter(x=>x.stage===23)]]) {
  ablation[name]={};
  for (const mode of ["author","genre","both"]) {
    const added=rows.filter((r,i)=>subset.includes(r)&&probes[i].modes.includes(mode));
    ablation[name][mode]=Object.fromEntries(["yes","no","uncertain"].map(l=>[l,added.filter(r=>r.label===l).length]));
  }
}
const result = {ablation,planned:seen.size,complete:stages.reduce((s,t)=>s+t.complete,0),stages,groups};
eq(result.planned,48);
const cases = JSON.parse(readFileSync(new URL("next-cases.json",import.meta.url)));
for (const c of cases) {
  const r = rows.find(r=>r.task===c.task && r.id===c.id);
  ok(c.task.startsWith("P23-"));
  eq(r.label,c.expected?"yes":"no");
  eq(r.eligible,c.eligible ?? false);
}
if (process.argv[2]==="--print") console.log(JSON.stringify(result,null,2));
else {
  eq(result,JSON.parse(readFileSync(new URL("cohorts.json",import.meta.url))));
  console.log("48 attempted titles, paired candidates, selections and coverage on complete trials verified.",groups.all);
}
