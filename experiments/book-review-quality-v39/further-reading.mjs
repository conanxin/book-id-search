/** Additional reading is surfaced after a match and remains independent of the
 * failed-page alternative metric. This diagnostic never requests page content. */
import {readFileSync,writeFileSync} from "node:fs";
import {deepStrictEqual as eq} from "node:assert";
const file=name=>new URL(name+".json",import.meta.url);
const read=name=>JSON.parse(readFileSync(file(name)));
const current=read("results"),old=read("../book-review-quality-v38/results");
const report=read("alternatives");
const rows=[];
for (const r of report.rows) {
  if (r.selected.length!==1 || !r.choices.length || r.pages.find(p=>p.id===r.selected[0]).state!=="match")continue;
  eq(r.broken,[]);
  eq(r.options,[]);
  const task=[...old.tasks,...current.tasks].find(t=>t.task===r.task);
  const choices=r.choices.map(id=>({id,label:task.rows.find(x=>x.id===id).label}));
  rows.push({task:r.task,sourceId:r.selected[0],choices});
}
const result={task_id:report.task_id,rows};
if(process.argv[2]==="--record")writeFileSync(file("further-reading"),JSON.stringify(result,null,2)+"\n",{flag:"wx"});
else eq(read("further-reading"),result);
console.log(JSON.stringify(rows));
