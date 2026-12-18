// Post-trial serialization only. The probe visits books in task order, while
// the P27 manifest puts a second B7 example after the first B8 example.
// Keep the original JSON locally and verify that only the row order differs.
import {readFileSync, writeFileSync} from "node:fs";
import {deepStrictEqual as eq} from "node:assert";
import {createHash} from "node:crypto";

const file = name => new URL(name, import.meta.url);
const manifest = JSON.parse(readFileSync(file("../book-review-quality-v26/next-cases.json")));
const raw = readFileSync(file("probe.json"));
const probe = JSON.parse(raw);
const key = item => item.task + "/" + item.id;
const index = new Map(probe.controls.map(x => [key(x),x]));
eq(index.size,probe.controls.length);
eq(new Set(manifest.map(key)).size,manifest.length);
eq(index.size,manifest.length);
const ordered = manifest.map(row => {
  const original = index.get(key(row));
  const {before,after,...evidence} = original;
  eq(evidence,row);
  eq([typeof before,typeof after],["boolean","boolean"]);
  return original;
});
const changed = ordered.flatMap((x,i) => x===probe.controls[i] ? [] : [i+1]);
if (changed.length) {
  eq(changed,[16,17]);
  console.log("raw probe sha256",createHash("sha256").update(raw).digest("hex"));
  writeFileSync(file("../../progress/review-evidence-p28/probe.original.json"),raw,{mode:0o600,flag:"wx"});
  writeFileSync(file("probe.json"),JSON.stringify({...probe,controls:ordered},null,2)+"\n");
}
console.log("Manifest verified. Rows reordered:",changed);
