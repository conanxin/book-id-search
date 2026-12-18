// Check aggregate claims without raw search or page content.
import {readFileSync} from "node:fs";
import {deepStrictEqual as eq,ok} from "node:assert";
const read = name => JSON.parse(readFileSync(new URL(name+".json", import.meta.url)));
const fresh = read("results"), probe = read("probe"), surnames = read("surname-history");
const next = read("next-cases");
eq(next.length,48);
eq(new Set(next.map(x=>x.task+"-"+x.id)).size,next.length);
for(const x of next) {
  const card = fresh.tasks.find(t=>t.task===x.task).rows.find(r=>r.id===x.id);
  eq(x.label,card.label);
  ok(x.note.trim());
}
const {rows,totals} = surnames;
eq(rows.length,totals.books);
eq(rows.reduce((sum,r)=>sum+r.positions,0),totals.positions);
for(const k of ["P36","P37","real","shared","keepOthers"]) eq(rows.flatMap(r=>r[k]).length,totals[k]);
eq(rows.flatMap(r=>r.P37.filter(id=>!r.P36.includes(id))).length,totals.new);
eq(probe.controls.filter(x=>!x.before && x.after).map(x=>x.label),Array(8).fill("yes"));
const prior = read("../book-review-quality-v35/page-audit");
const failures = prior.filter(x=>x.reason!=="contrast" && x.error);
const retest = read("reader-recheck").rows;
eq(retest.length,failures.length);
for(const r of failures) {
  const row = retest.find(x=>x.id===r.task+"-"+r.id);
  eq(row.host,new URL(r.url).hostname);
  eq(row.prior,r.error);
  if(r.error==="BOOK_SOURCE_UNREADABLE") {
    eq(row.events.at(-1)[0],200);
    ok(row.scripts && !row.articles && ["none","script notice only"].includes(row.static_text));
  } else eq(row.error,r.error);
}
const reprints = read("reprints"), alts = read("alternatives"), dev = read("development");
eq(reprints.total_reads, retest.length+reprints.added+alts.requested+dev.pages+read("page-audit").length);
eq(reprints.rows.filter(x=>!x.reused).length,reprints.added);
for(const r of reprints.rows.filter(x=>x.reused)) {
  const page = alts.rows.find(t=>t.task===r.task).pages.find(p=>p.id===r.id);
  eq([r.status,r.receipt_sha256],[page.state,page.receipt_sha256]);
}
for(const pair of reprints.groups) {
  eq(pair.strong,pair.common>=300 && pair.common>=.8*Math.min(pair.left,pair.right));
}
const collection = reprints.rows.filter(r=>r.task==="P36-B5" && r.status==="match");
eq(collection.map(r=>r.id),["W1","W4","W9"]);
for(const row of collection.slice(1)) ok(reprints.groups.some(p=>p.task===row.task && p.a==="W1" && p.b===row.id && p.strong));
eq(read("additional-controls").leaks,{P36:0,P37:0});
const pairs = read("history-pairs");
eq(pairs.changed.length,7);
ok(pairs.changed.every(p=>p.task==="P36-B4"||p.task==="P36-B5"));
eq(read("fresh-pairs").changed,[]);
console.log("P37 supplemental checks passed");
