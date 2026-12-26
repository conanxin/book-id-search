/** Post-trial diagnostics on the original cards only. No provider calls. */
import { deepStrictEqual as eq, ok } from "node:assert";
import { readFileSync, writeFileSync } from "node:fs";
import { assessBookReviewCandidate } from "../../apps/api/src/ai/book-web-review-candidate.js";
import { dir, hash, out, read, plan } from "./baseline.js";

const fresh = read(dir+"results.json");
const urls = new Set<string>();
const tasks = [];
for (const task of fresh.tasks) {
  const bytes = readFileSync(out+"live/"+task.task+"/receipt.json");
  eq(hash(bytes),task.capture_sha256);
  const r = JSON.parse(bytes.toString());
  const cards = r.selectors.P33.response.sources;
  const missed: Record<string,string[]> = {};
  for (const [i, card] of cards.entries()) {
    const row = task.rows[i];
    eq([card.id,card.url,hash(JSON.stringify([card.title,card.excerpt]))],
      [row.id,row.url,row.input_sha256]);
    ok(!urls.has(card.url), "Repeated URL needs per-card correspondence");
    urls.add(card.url);
    const raw = r.searchClient.results.find((x:any)=>x.url===card.url);
    ok(raw);
    const cut = {title:raw.title.trim().replace(/\s+/g," ").length>card.title.length,
      excerpt:raw.excerpt.trim().length>card.excerpt.length};
    const {work,genre,edition,eligible} = assessBookReviewCandidate(card,r.catalog,cut);
    if(eligible) ok(row.P33.eligible);
    if (row.P33.eligible || row.label!=="yes") continue;
    const flags = [
      work.titleForm==="not_seen" || work.titleAmbiguous ? "title" : "",
      !work.authorTextSeen && edition.isbnText!=="matched" ? "author" : "",
      !genre.reviewTextSeen ? "genre" : "",
      genre.nonReviewTextSeen ? "non_review" : "",
    ].filter(Boolean).join("+") || "other";
    (missed[flags] ??= []).push(card.id);
  }
  tasks.push({task:task.task,model:r.model,missed});
}
eq(urls.size, fresh.summary.sources);
eq(tasks.length+fresh.failed.length,plan.tasks.length);
const report={task_id:plan.task_id,unique_urls:urls.size,tasks};
console.log(JSON.stringify(report));
writeFileSync(dir+"diagnostics.json",JSON.stringify(report,null,2)+"\n");
