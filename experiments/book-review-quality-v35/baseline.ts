import { readFileSync, mkdirSync, writeFileSync, renameSync } from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { deepStrictEqual, ok } from "node:assert";
import { createBookWebResearchService } from "../../apps/api/src/ai/book-web-research.js";

export const dir = "experiments/book-review-quality-v35/", out = "progress/review-evidence-p36/";
export const read = (path: string) => JSON.parse(readFileSync(path, "utf8"));
export const hash = (data: string | Buffer) => createHash("sha256").update(data).digest("hex");
export const plan = read(dir + "protocol.json");

// The old service, candidate and passage imports must all resolve to the same
// revision. Only the identical shared dependencies come from the working tree.
export async function services(parent = plan.parent_commit) {
  ok(/^[a-f0-9]{40}$/.test(parent));
  for (const [file, digest] of Object.entries(plan.frozen_source_hashes)) {
    deepStrictEqual(hash(readFileSync(file)), digest, file);
  }
  const path = resolve(out, "baseline");
  mkdirSync(path, {recursive:true});
  for (const [file, digest] of Object.entries(plan.baseline_source_hashes)) {
    const code = execFileSync("git", ["show", parent + ":" + file], { encoding: "utf8" });
    deepStrictEqual(hash(code), digest, file);
    const rewritten = code.replaceAll('from "../s32/', 'from "../../../apps/api/src/s32/')
      .replace(/from "\.\/(?!book-web-review-)/g, 'from "../../../apps/api/src/ai/');
    const target = resolve(path, file.split("/").at(-1)!);
    const tmp = target + "." + process.pid + ".tmp";
    writeFileSync(tmp, rewritten);
    renameSync(tmp, target);
  }
  const prior = await import(pathToFileURL(resolve(path, "book-web-research.ts")).href);
  return { P35: prior.createBookWebResearchService as typeof createBookWebResearchService, P36: createBookWebResearchService };
}
