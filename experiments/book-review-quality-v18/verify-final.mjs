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
const stage = "experiments/book-review-quality-v18";
const archive = "3870c148308c05587aba19017f9062665f510642";
const git = (...args) => execFileSync("git", args, { cwd:root });
const trial = JSON.parse(git("show",archive+":"+stage+"/protocol.json").toString());
const revisions = new Map([
  ["apps/api/src/ai/book-web-review-candidate.ts", "91eac2bdcccde11664032471bcd745a60354e5225aaeb3e3f3da546fdc8d6de4"],
  ["apps/api/src/ai/book-web-review-candidate.test.ts", "4717b9b4d9a6c214520926bf13689fb019013377741588c02b733f5154aaa91b"],
  ["apps/api/src/ai/book-web-review-identity.ts", "d404a8720eb07ae883ead9334e8b7a0efdf92a0d93dac72af076125e09975b06"],
]);
const frozen = mkdtempSync(join(tmpdir(),"review-p19-"));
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
  console.log("Verified frozen P19, unchanged results and three amended source files.");
} finally {
  rmSync(frozen,{recursive:true,force:true});
}
