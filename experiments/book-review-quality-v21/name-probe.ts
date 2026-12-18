/** Exploratory only. No new retrieval, relabeling, model calls or application changes. */
import { readFileSync, writeFileSync } from "node:fs";
import { deepStrictEqual as eq } from "node:assert";
import { assessBookReviewCandidate as assess } from "../../apps/api/src/ai/book-web-review-candidate.js";
import { dir, out, hash, read } from "./baseline.js";

const variants: Record<string, string[]> = {
  "P22-B2":["简·奥斯汀","简·奥斯丁"],
  "P22-B3":["弗吉尼亚·吴尔夫","弗吉尼亚·伍尔夫","弗吉尼亚·伍尔芙","弗吉尼亚·吴尔芙","维吉尼亚·吴尔芙"],
  "P22-B4":["查蒂·史密斯","扎迪·史密斯"],
  "P22-B5":["西奥多·德莱塞","西奥多·德莱赛"],
};
const shifts = [];
let attribution;
for (const task of read(dir+"results.json").tasks) {
  const bytes = readFileSync(out+"live/"+task.task+"/receipt.json");
  eq(hash(bytes),task.capture_sha256);
  const r = JSON.parse(bytes.toString());
  for (const [i,card] of r.selectors.P22.response.sources.entries()) {
    const raw = r.searchClient.results.find((x:any)=>x.url===card.url);
    const cut = {title:raw.title.trim().replace(/\s+/g," ").length>card.title.length,
      excerpt:raw.excerpt.trim().length>card.excerpt.length};
    const row = task.rows[i], before = assess(card,r.catalog,cut);
    eq([row.id,row.input_sha256,row.P22.eligible],[card.id,hash(JSON.stringify([card.title,card.excerpt])),before.eligible]);
    if (task.task==="P22-B1" && card.id==="W4") {
      const swapped = {...r.catalog,author:"鲁迅著",isbn:""};
      const masked = {...card,excerpt:card.excerpt.replaceAll("鲁迅说","有人说")};
      attribution = {task:task.task,id:card.id,actual:before.eligible,
        swapped:assess(card,swapped,cut).eligible,
        swapped_masked:assess(masked,swapped,cut).eligible,actual_masked:assess(masked,r.catalog,cut).eligible};
    }
    const names=variants[task.task];
    if (!names) continue;
    for (const v of names.slice(1)) {
      const author=r.catalog.author.replace(names[0],v);
      const after=assess(card,{...r.catalog,author},cut);
      if (before.eligible!==after.eligible || before.work.authorTextSeen!==after.work.authorTextSeen)
        shifts.push({task:task.task,id:card.id,label:row.label,v,
          author:[before.work.authorTextSeen,after.work.authorTextSeen],eligible:[before.eligible,after.eligible]});
    }
  }
}
const report={attribution,shifts};
if (process.argv[2]==="--save") writeFileSync(dir+"name-probe.json",JSON.stringify(report,null,2)+"\n");
else eq(report,read(dir+"name-probe.json"));
console.log(attribution,shifts.length,"changes including repeated positions");
