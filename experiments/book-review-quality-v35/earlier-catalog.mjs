/** Post-hoc feasibility study only. No labels or current-phase books are used
 * to build an earlier catalog. This is a stress test, never a product rule. */
import {readFileSync,writeFileSync} from "node:fs";
import {deepStrictEqual as eq} from "node:assert";
import {createHash} from "node:crypto";
const file=name=>new URL(name,import.meta.url);
const read=name=>JSON.parse(readFileSync(file(name)));
const plan=read("protocol.json"), source=read("surname-history.json");
const paths=read("../../progress/review-evidence-p36/history.json");
const country=s=>({美:"美国",英:"英国",俄:"俄罗斯",俄国:"俄罗斯",德:"德国",法:"法国",苏:"苏联",日:"日本"}[s]??s);
function parse(value) {
  const [,c,full]=/^\(([^)]+)\) *(.+?)(?:原)?著(?:;|$)/u.exec(value.normalize("NFKC"));
  return {key:country(c)+"·"+full.split("·").at(-1),full};
}
const ordered=[];
for(let n=18;n<=35;n++){
  for(const t of read("../book-review-quality-v"+(n-1)+"/results.json").tasks){
    const r=source.rows.find(x=>x.task===t.task);
    if(!r) continue;
    const bytes=readFileSync(paths["p"+n][t.task]);
    eq(createHash("sha256").update(bytes).digest("hex"),t.capture_sha256);
    const book=JSON.parse(bytes).catalog;
    ordered.push({n,book,...r});
  }
}
eq(ordered.length,source.totals.books);
const compare=(minimum,oneSpelling)=>{
  const rows=[];
  for(const r of ordered){
    const actual=parse(r.book.author),fake=parse(r.author);
    eq(actual.key,fake.key);
    const prior=ordered.filter(k=>k.n<r.n && k.book.title!==r.book.title && parse(k.book.author).key===actual.key);
    const works=new Set(prior.map(p=>p.book.title));
    const names=new Set(prior.map(p=>parse(p.book.author).full));
    if(works.size<minimum || oneSpelling && names.size!==1)continue;
    rows.push({task:r.task,distinct_works:works.size,spellings:names.size,known:names.has(actual.full),
      withheld_authentic:names.has(actual.full)?[]:r.real,
      withheld_synthetic:names.has(fake.full)?[]:r.P36});
  }
  return {minimum,oneSpelling,books:rows.length,
    withheld_authentic:rows.flatMap(t=>t.withheld_authentic).length,
    withheld_synthetic:rows.flatMap(t=>t.withheld_synthetic).length,rows};
};
const report={task_id:plan.task_id,scenarios:[compare(1,false),compare(2,false),compare(2,true),compare(3,true)]};
for(const {rows,...stats} of report.scenarios)console.log(JSON.stringify(stats),rows.filter(r=>r.withheld_authentic.length).map(r=>r.task));
if(process.argv[2]==="--record")writeFileSync(file("earlier-catalog.json"),JSON.stringify(report,null,2)+"\n",{flag:"wx"});
else eq(read("earlier-catalog.json"),report);
