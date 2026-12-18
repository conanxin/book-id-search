/** P37 development diagnostic. Run only after the primary and alternatives
 * archives are complete. Collect previously unread reprints once, never use
 * these results to supplement the primary score or to change ranking. */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { deepStrictEqual as eq, ok } from "node:assert";
import { dir, out, plan, read, hash } from "./baseline.js";
import { createBookWebSourceReader, BookWebSourceError } from "../../apps/api/src/ai/book-web-source.js";
import { excerptCheck } from "../../apps/web/src/library/bookWebSourceOverlap.js";

const collect = process.argv[2] === "--collect";
const reader = createBookWebSourceReader(), paths = read(out+"history.json").p36;
const alt = read(dir+"alternatives.json"), prior = read(dir+"development.json");
const spent = 7 + read(dir+"page-audit.json").length + prior.pages + alt.requested;
const rows = [], groups = [];
let added = 0;
for (const [task, ids] of [["P36-B4",["W1","W10"]],["P36-B5",["W1","W3","W4","W9"]]] as const) {
  const r = read(paths[task]), cards = r.selectors.P36.response.sources;
  const known = alt.rows.find((t:any)=>t.task===task).pages;
  const dev = prior.rows.find((t:any)=>t.task===task);
  const grams = new Map<string, Set<string>>();
  for (const id of ids) {
    const card = cards.find((s:any)=>s.id===id);
    const key = task+"-"+id+".json";
    const path = [out+"development/",out+"alternative-reads/",out+"reprint-"].map(d=>d+key).find(existsSync) ?? out+"reprint-"+key;
    const reused = [...known,...dev.audit].find(p=>p.id===id);
    if (!reused) {
      ok(spent+(++added)<=plan.budgets.page_read_attempts_max);
      if (collect && !existsSync(path)) {
        const sourceToken = reader.issueToken(r.catalog.id,card);
        ok(sourceToken);
        let data;
        try {
          const {snapshotToken:_,...page} = await reader.read(r.catalog.id,{sourceToken});
          data = {page};
        } catch(e) { data={error:e instanceof BookWebSourceError ? e.code : "NO_READABLE_SOURCE"}; }
        writeFileSync(path,JSON.stringify(data),{flag:"wx",mode:0o600});
      }
    }
    const bytes = readFileSync(path), {page,error} = JSON.parse(bytes.toString());
    if (reused) eq(hash(bytes),reused.receipt_sha256);
    const status = page ? excerptCheck(card,page) : error;
    if (page) eq([page.bookId,page.sourceId,page.requestedUrl],[r.catalog.id,id,card.url]);
    rows.push({task,id,host:new URL(card.url).hostname,status,reused:!!reused,receipt_sha256:hash(bytes)});
    if (status !== "match") continue;
    const text = execFileSync("python3",["-c","import sys,opencc;sys.stdout.write(opencc.OpenCC('t2s').convert(sys.stdin.read()))"],{input:page.text,encoding:"utf8"});
    const chars = [...text.replace(/[^\p{L}\p{N}]/gu,"")], set = new Set<string>();
    for (let i=0;i+24<=chars.length;i++) set.add(chars.slice(i,i+24).join(""));
    grams.set(id,set);
  }
  for (const [a,x] of grams) for (const [b,y] of grams) if (a<b) {
    const common = [...x].filter(k=>y.has(k)).length;
    groups.push({task,a,b,left:x.size,right:y.size,common,strong:common>=300 && common>=0.8*Math.min(x.size,y.size)});
  }
}
const report = {task_id:plan.task_id,added,total_reads:spent+added,rows,groups};
if (collect) writeFileSync(dir+"reprints.json",JSON.stringify(report,null,2)+"\n",{flag:"wx"});
else eq(read(dir+"reprints.json"),report);
console.log(added, spent+added,rows.map(r=>[r.task,r.id,r.status]),groups.map(p=>[p.a,p.b,p.common,p.strong]));
