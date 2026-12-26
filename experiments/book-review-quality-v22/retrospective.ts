/** Post-trial sensitivity only. Keep all external calls disabled and use
 * label/receipt hashes from each original trial. No card text in the output. */
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { deepStrictEqual as eq, ok } from "node:assert";
import { assessBookReviewCandidate as assess } from "../../apps/api/src/ai/book-web-review-candidate.js";
import { dir, out, hash, read, plan } from "./baseline.js";

async function run() {
  const file = "apps/api/src/ai/book-web-review-candidate.ts";
  const code = readFileSync(file,"utf8");
  eq(hash(code),plan.frozen_source_hashes[file]);
  const author="const authorTextSeen = ", genre="const genre = { reviewTextSeen: ";
  for(const part of [author,genre]) eq(code.split(part).length,2);
  const root = mkdtempSync(out+"retrospective-");
  const paths=read(out+"history.json");
  try {
    const all:{mode:string;fn:typeof assess}[]=[];
    for(const [mode,keys] of [["author",[author]],["genre",[genre]],["both",[author,genre]]] as const) {
      const path=resolve(root,mode+".ts");
      let body=code.replaceAll('from "./','from "../../../apps/api/src/ai/');
      for(const key of keys) body=body.replace(key,key+"true || ");
      writeFileSync(path,body);
      all.push({mode,fn:(await import(pathToFileURL(path).href)).assessBookReviewCandidate});
    }
    const rows=[];
    for(let stage=18;stage<=23;stage++) {
      const result=read("experiments/book-review-quality-v"+(stage-1)+"/results.json");
      for (const task of result.tasks) {
        const file=stage===23?out+"live/"+task.task+"/receipt.json":paths["p"+stage][task.task];
        const bytes=readFileSync(file);
        eq(hash(bytes),task.capture_sha256);
        const r=JSON.parse(bytes.toString());
        const cards=r.selectors["P"+stage].response.sources;
        eq(cards.length,task.rows.length);
        for (const [i,c] of cards.entries()) {
          const x=task.rows[i];
          eq([x.id,x.input_sha256],[c.id,hash(JSON.stringify([c.title,c.excerpt]))]);
          const raw=r.searchClient.results.find((s:any)=>s.url===c.url);
          const cut={title:raw.title.trim().replace(/\s+/g," ").length>c.title.length,
            excerpt:raw.excerpt.trim().length>c.excerpt.length};
          const actual=assess(c,r.catalog,cut);
          const modes=[];
          for(const {mode,fn} of all) {
            const after=fn(c,r.catalog,cut);
            if(actual.eligible) ok(after.eligible);
            if(!actual.eligible && after.eligible) modes.push(mode);
          }
          rows.push({task:task.task,id:x.id,base:actual.eligible,modes});
        }
      }
    }
    if(process.argv[2]==="--print") console.log(JSON.stringify(rows,null,2));
    else eq(rows,read(dir+"retrospective.json"));
  } finally { rmSync(root,{recursive:true,force:true}); }
}
run().catch(e=>{console.error(e);process.exitCode=1;});
