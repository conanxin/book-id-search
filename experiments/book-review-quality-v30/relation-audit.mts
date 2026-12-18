/** Post-freeze local diagnostics. Only old cards, no provider calls.
 * Counts changed evidence in individual candidate checks. These numbers
 * do not imply a live model would select a candidate. */
import { deepStrictEqual as eq, ok } from "node:assert";
import { readFileSync, writeFileSync } from "node:fs";
import { assessBookReviewCandidate as assess } from "../../apps/api/src/ai/book-web-review-candidate.js";
import { dir, out, read, hash, plan } from "./baseline.js";
const paths=read(out+"history.json");
const rows = [];
const panels = [];
let total = 0;
const changed=read(dir+"replay.json").changed;
for(let n=18;n<=30;n++){
  const archive=read("experiments/book-review-quality-v"+(n-1)+"/results.json");
  for(const t of archive.tasks){
    const bytes=readFileSync(paths["p"+n][t.task]);
    eq(hash(bytes),t.capture_sha256);
    const r=JSON.parse(bytes.toString()), catalog=r.catalog;
    const batch=changed.find((x:any)=>x.task===t.task);
    for(const [i,card] of r.selectors["P"+n].response.sources.entries()){
      const row=t.rows[i];
      eq(row.id,card.id);
      const raw=r.searchClient.results.find((x:any)=>x.url===card.url);
      const cut={title:raw.title.trim().replace(/\s+/g," ").length>card.title.length,
        excerpt:raw.excerpt.trim().length>card.excerpt.length};
      const check=assess(card,catalog,cut);
      ++total;
      if (card.excerpt.includes("书籍介绍") && check.genre.nonReviewTextSeen) {
        const without=assess({...card,excerpt:card.excerpt.replaceAll("书籍介绍","栏目文字")},catalog,cut);
        if(!without.genre.nonReviewTextSeen) panels.push({task:t.task,id:row.id,label:row.label});
      }
      if (!batch || batch.P30.candidates.includes(card.id) || !batch.P31.candidates.includes(card.id)) continue;
      ok(check.eligible);
      const alternate={...catalog,title:catalog.title+"续篇",isbn:""};
      const other = catalog.author.replace(/^（[^）]+）[\p{Script=Han}]+·/u, (s:string)=>s.split("）")[0]+"）另名·");
      const role = "本书作者：另一人。";
      const panel = "出版社 甲 ISBN 9781234567890 评分 ★★★★★ 书籍介绍 ";
      const variants = {
        otherTitle:assess(card,alternate,cut).eligible,
        ...(other===catalog.author ? {} : {sameFamily:assess(card,{...catalog,author:other,isbn:""},cut).eligible}),
        competingAttribution:assess({...card,excerpt:role+card.excerpt},catalog,cut).eligible,
        ratingPanel:assess({...card,excerpt:panel+card.excerpt},catalog,cut).eligible,
        film:assess({...card,title:card.title+" 观后感"},catalog,cut).eligible,
        titleCut:assess(card,catalog,{title:true}).eligible,
        excerptCut:assess(card,catalog,{excerpt:true}).eligible,
      };
      rows.push({task:t.task,id:row.id,label:row.label,variants});
    }
  }
}
eq(rows.length,read(dir+"replay.json").summary.newly_eligible.yes);
const pairs=rows.flatMap(r=>Object.entries(r.variants));
console.log(total,panels.length,panels.filter(p=>p.label!=="no"),rows.length,pairs.length,
  rows.filter(r=>Object.values(r.variants).includes(true)));
writeFileSync(dir+"relation-audit.json",JSON.stringify({task_id:plan.task_id,total,panels,rows},null,2)+"\n");
