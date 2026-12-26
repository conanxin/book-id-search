/** Check the published data at the final revision while verifying the
 * original frozen trial against its actual source files. Requires git history. */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { deepStrictEqual as eq } from "node:assert";
import { createHash } from "node:crypto";

const root = fileURLToPath(new URL("../../", import.meta.url));
const stage = "experiments/book-review-quality-v17";
const archive = "937a7905b5637c568478e26b587e8b1b1f5b3a86";
const git = (...args) => execFileSync("git", args, { cwd:root });
const trial = JSON.parse(git("show",archive+":"+stage+"/protocol.json").toString());
const revisions = new Map([
  ["apps/api/src/ai/book-web-review-identity.ts","5dcc225637003e31e9e88c16c61645015587479f4fed8aa9dc852ccbf53efe36"],
  ["apps/api/src/ai/book-web-review-candidate.ts","23bddeea67d265840e669ace0cb0171dfadf85eb59b8074f0aea299d128d1005"],
]);
const frozen = mkdtempSync(join(tmpdir(),"review-p18-"));
try {
  const files = git("ls-tree","-r","--name-only",archive,"--",stage).toString().trim().split("\n");
  const paths = new Set([...Object.keys(trial.frozen_source_hashes), ...files]);
  for (const path of paths) {
    const current = readFileSync(join(root,path));
    const bytes = revisions.has(path) ? git("show",archive+":"+path) : current;
    if (revisions.has(path)) eq(createHash("sha256").update(current).digest("hex"),revisions.get(path),path);
    if (files.includes(path) && path !== stage+"/README.md") eq(current,git("show",archive+":"+path),path);
    const dest = join(frozen,path);
    mkdirSync(dirname(dest),{recursive:true});
    writeFileSync(dest,bytes);
  }
  execFileSync(process.execPath,[join(frozen,stage,"verify.mjs")],{stdio:"inherit"});
  console.log("Verified frozen P18, unchanged results and two amended source files.");
} finally {
  rmSync(frozen,{recursive:true,force:true});
}
