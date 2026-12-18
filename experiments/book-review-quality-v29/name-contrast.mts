// Post-trial diagnostic only. Keep catalog, source IDs and all labels unchanged.
// Rewrite selected strings on cloned cards to isolate attribution problems.
// These are hypotheses, not author aliases for use in the application.
import { deepStrictEqual as eq } from "node:assert";
import { readFileSync, writeFileSync } from "node:fs";
import { dir, out, read, hash } from "./baseline.js";
import { assessBookReviewCandidate as assess } from "../../apps/api/src/ai/book-web-review-candidate.js";

const tasks = read(dir+"results.json").tasks;
const cases: [number, RegExp, string][] = [
  [1,/马克[.]?吐温/gu,"马克·吐温"],
  [3,/(?<!弗里德里希·)尼采/gu,"弗里德里希·尼采"],
  [4,/(?:安托万·(?:德·)?)?圣·?埃克苏佩里/gu,"安东尼·圣·埃克苏佩里"],
];
const report = [];
for (const [index, pattern, full] of cases) {
  const task = tasks[index-1];
  const bytes = readFileSync(out+"live/"+task.task+"/receipt.json");
  eq(hash(bytes),task.capture_sha256);
  const r = JSON.parse(bytes.toString());
  const cards = r.selectors.P30.response.sources;
  const replaced = [], gained = [], lost = [], resolved = [], boundary = [], declared = [];
  for(const [i,c] of cards.entries()) {
    const row = task.rows[i];
    eq([c.id,hash(JSON.stringify([c.title,c.excerpt]))],[row.id,row.input_sha256]);
    const raw = r.searchClient.results.find((v:any)=>v.url===c.url);
    const cut = {title:raw.title.trim().replace(/\s+/g," ").length>c.title.length,
      excerpt:raw.excerpt.trim().length>c.excerpt.length};
    const before = assess(c,r.catalog,cut);
    const title = c.title.replace(pattern,full), excerpt = c.excerpt.replace(pattern,full);
    if (title===c.title && excerpt===c.excerpt) continue;
    replaced.push(c.id);
    const after = assess({...c,title,excerpt},r.catalog,cut);
    // Deliberately artificial positive controls. Separate local context
    // from spelling, then give the matcher an unambiguous attribution.
    if (index === 4 && row.label === "yes") {
      const punctuated = excerpt.replaceAll(full,"，"+full+"，");
      if (assess({...c,title,excerpt:punctuated},r.catalog,cut).eligible) boundary.push(c.id);
      const credit = "《"+r.catalog.title+"》作者"+full+"。";
      if (assess({...c,title,excerpt:credit+excerpt},r.catalog,cut).eligible) declared.push(c.id);
    }
    if (!before.work.authorTextSeen && after.work.authorTextSeen) resolved.push(c.id);
    if (!before.eligible && after.eligible) gained.push({id:c.id,label:row.label});
    if (before.eligible && !after.eligible) lost.push({id:c.id,label:row.label});
  }
  report.push({task:task.task,replaced,resolved,gained,lost,...(index===4 ? {boundary,declared} : {})});
}
console.log(JSON.stringify(report));
writeFileSync(dir+"name-contrast.json",JSON.stringify(report,null,2)+"\n");
