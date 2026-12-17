/** Secondary diagnostics. Keep page correspondence separate from excerpt labels. */
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { deepStrictEqual as eq } from "node:assert";

const bytes = file => readFileSync(new URL(file,import.meta.url));
const load = file => JSON.parse(bytes(file));
const digest = b => createHash("sha256").update(b).digest("hex");
const tasks = load("./results.json").tasks;
const pages = load("./page-audit.json");
const originals = process.argv.includes("--receipts");
const out = "../../progress/review-evidence-p15/";
const source = new Map(pages.map(p=>[p.url,p]));
const counts = [];
for (const policy of ["P14","P15"]) {
  const hits = tasks.map(t=>t.rows.filter(r=>r[policy].selected && source.get(r.url)?.correspondence==="match"));
  const shown = tasks.flatMap(t=>t[policy].final);
  const summary = {policy, proposed:tasks.flatMap(t=>t[policy].model).length, shown:shown.length,
    books:tasks.filter(t=>t[policy].final.length).length, matched:hits.flat().length,
    booksWithMatch:hits.filter(rows=>rows.length).length };
  if (originals) {
    let characters = 0, sources = 0;
    for (const t of tasks) {
      const raw = bytes(out+"live/"+t.task+"/receipt.json");
      eq(digest(raw),t.capture_sha256);
      const {input} = JSON.parse(raw).selectors[policy];
      if (!input) continue;
      characters += [...JSON.stringify(input)].length;
      sources += input.sources.length;
    }
    Object.assign(summary,{characters,sources});
  }
  counts.push(summary);
}
console.table(counts);
console.table(["new","lost","shared","contrast","development","archive-gain"].map(reason=>{
  const entries = pages.filter(p=>p.reason===reason);
  return {reason, attempted:entries.length, matched:entries.filter(p=>p.correspondence==="match").length,
    placeholder:entries.filter(p=>p.correspondence==="placeholder").length, errors:entries.filter(p=>p.error).length};
}));

// A descriptive post-trial check for reprints among matched selected pages.
// Pages without text cannot be deduplicated here. Do not modify the selections.
if (originals) {
  for (const t of tasks) {
    const compared = [];
    for (const row of t.rows.filter(r=>r.P14.selected || r.P15.selected)) {
      const p = source.get(row.url);
      if (p.correspondence!=="match") continue;
      const raw = bytes(out+"pages/"+p.task+"-"+p.id+".json");
      eq(digest(raw),p.receipt_sha256);
      const text = [...JSON.parse(raw).page.text.replace(/[^\p{L}\p{N}]/gu,"")];
      const grams = new Set();
      for (let i=0;i+24<=text.length;i++) grams.add(text.slice(i,i+24).join(""));
      for (const prev of compared) {
        const shorter = Math.min(grams.size,prev.grams.size);
        const common = [...grams].filter(g=>prev.grams.has(g)).length;
        if (shorter && common/shorter>=0.8) console.log(t.task,prev.id,p.id,{common,shorter});
      }
      compared.push({id:p.id,grams});
    }
  }
}
