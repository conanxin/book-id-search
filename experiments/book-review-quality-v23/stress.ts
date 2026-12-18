import {readFileSync,writeFileSync} from "node:fs";
import {recoverReviewIds} from "../../apps/api/src/ai/book-web-review-recovery.js";
import {assessBookReviewCandidate as assess} from "../../apps/api/src/ai/book-web-review-candidate.js";
import {deepStrictEqual as eq,ok} from "node:assert";
import {createHash} from "node:crypto";
const read=(p:string)=>JSON.parse(readFileSync(p,"utf8"));
const dir="experiments/book-review-quality-v23/", out="progress/review-evidence-p24/";
const paths=read(out+"history.json");
const hash=(v:string|Buffer)=>createHash("sha256").update(v).digest("hex");
const rows=[],isolated=[],swaps=[], totals:any={yes:0,no:0,uncertain:0};
let changed=0,checks=0;
for(let n=18;n<=23;n++) {
  const prefix="experiments/book-review-quality-v"+(n-1)+"/";
  const tasks=read(prefix+"results.json").tasks;
  for(const task of tasks) {
    const raw=readFileSync(paths["p"+n][task.task]);
    eq(hash(raw),task.capture_sha256);
    const r=JSON.parse(raw.toString());
    const cards=r.selectors["P"+n].response.sources;
    const filtered=[],strict=[];
    const book=r.catalog;
    for (const [i,c] of cards.entries()) {
      const row=task.rows[i], orig=r.searchClient.results.find((s:any)=>s.url===c.url);
      eq([c.id,hash(JSON.stringify([c.title,c.excerpt]))],[row.id,row.input_sha256]);
      const cut={title:orig.title.trim().replace(/\s+/g," ").length>c.title.length, excerpt:orig.excerpt.trim().length>c.excerpt.length};
      const x=assess(c,book,cut);
      if(x.eligible){strict.push(c.id);continue}
      totals[row.label]++;
      if(!x.genre.nonReviewTextSeen && x.edition.isbnText!=="mixed" && !cut.title) filtered.push(c);
    }
    const ids=recoverReviewIds(filtered,book);
    const single=filtered.flatMap(c=>recoverReviewIds([c],book));
    const labels=(id:string)=>task.rows.find((x:any)=>x.id===id).label;
    for(const id of single) isolated.push({task:task.task,id,label:labels(id)});
    for(const other of tasks) if(other!==task) {
      const author=read(paths["p"+n][other.task]).catalog.author;
      const wrong={...book,author,isbn:""};
      for (const c of filtered) {
        checks++;
        if(recoverReviewIds([c],wrong).length) swaps.push({task:task.task,id:c.id,other:other.task});
      }
    }
    if(!strict.length && ids.length)changed++;
    rows.push({task:task.task,strict,eligible:ids.map(id=>({id,label:labels(id)}))});
    if(process.argv[2]==="preview" && (ids.length || n===23)) console.log(task.task,book.title,strict.join(),ids.map(id=>id+labels(id)[0]).join(),single.join());
  }
}
const report={totals,changed,checks,swaps,isolated,rows};
if(process.argv[2]==="preview")console.log({totals,checks,swaps,changed});
else if(process.argv[2]==="--print")console.log(JSON.stringify(report,null,2));
else eq(report,read(dir+"stress.json"));
