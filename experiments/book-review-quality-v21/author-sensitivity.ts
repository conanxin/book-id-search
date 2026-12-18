/** Offline sensitivity analysis on the frozen search cards. Never used by
 * the application. The forced cue is deliberately unrealistic, not a fix. */
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { deepStrictEqual as eq, ok } from "node:assert";
import { assessBookReviewCandidate as assess } from "../../apps/api/src/ai/book-web-review-candidate.js";
import { dir, out, hash, read, plan } from "./baseline.js";

async function run() {
  const file = "apps/api/src/ai/book-web-review-candidate.ts";
  const code = readFileSync(file, "utf8");
  eq(hash(code), plan.frozen_source_hashes[file]);
  const old = "const authorTextSeen = ";
  eq(code.split(old).length, 2);
  // Evaluate an isolated copy. Keep actual names, titles, badges, ISBN,
  // conflicts and all negative and genre checks unchanged in both arms.
  const root = mkdtempSync(out+"sensitivity-");
  try {
    const path = resolve(root,"counterfactual.ts");
    writeFileSync(path, code.replace(old,old+"true || ").replaceAll('from "./', 'from "../../../apps/api/src/ai/'));
    const trial:typeof assess = (await import(pathToFileURL(path).href)).assessBookReviewCandidate;
    const added = [];
    let count = 0;
    for(const task of read(dir+"results.json").tasks) {
      const bytes=readFileSync(out+"live/"+task.task+"/receipt.json");
      eq(hash(bytes), task.capture_sha256);
      const r=JSON.parse(bytes.toString());
      for(const [i,card] of r.selectors.P22.response.sources.entries()) {
        const raw=r.searchClient.results.find((x:any)=>x.url===card.url);
        const cut={title:raw.title.trim().replace(/\s+/g," ").length>card.title.length,
          excerpt:raw.excerpt.trim().length>card.excerpt.length};
        const row=task.rows[i], before=assess(card,r.catalog,cut), after=trial(card,r.catalog,cut);
        eq([row.id,row.input_sha256,row.P22.eligible],[card.id,hash(JSON.stringify([card.title,card.excerpt])),before.eligible]);
        ok(!before.eligible || after.eligible);
        if(!before.eligible && after.eligible) {
          ok(!before.work.authorTextSeen);
          added.push({task:task.task,id:row.id,label:row.label});
        }
        count++;
      }
    }
    const report={positions:count,added};
    if(process.argv[2]==="--print") console.log(JSON.stringify(report,null,2));
    else eq(report,read(dir+"author-sensitivity.json"));
  } finally {
    rmSync(root,{recursive:true,force:true});
  }
}
run().catch(e=>{console.error(e);process.exitCode=1;});
