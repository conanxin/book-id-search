import { excerptCheck } from "../../apps/web/src/library/bookWebSourceOverlap.js";
/** Explicit page audit, never called by the application.
 * Collect once after annotation. Report can be regenerated without networking. */
import { ok, deepStrictEqual } from "node:assert";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dir, out, hash, read, plan, services } from "./baseline.js";
import { createBookWebSourceReader, BookWebSourceError } from "../../apps/api/src/ai/book-web-source.js";

const norm = (s:string)=>s.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu,"");
function overlap(a:string,b:string) {
  // Longest common contiguous run, in normalized UTF-16 units.
  let low=0, high=Math.min(a.length,b.length);
  while (low<high) {
    const k=Math.ceil((low+high)/2);
    let found=false;
    for (let i=0;i+k<=a.length;i++) {
      if (b.includes(a.slice(i,i+k))) { found=true; break; }
    }
    if (found) low=k;
    else high=k-1;
  }
  return low;
}
async function main() {
  await services(process.argv[2]);
  const collect=process.argv[3]==="collect";
  const reader=createBookWebSourceReader();
  const folder=out+"pages/";
  if (collect) mkdirSync(folder);
  const latest=read(out+"history.json").p14;
  const live=read(out+"live/launcher-receipt.json");
  const prior=read(dir+"replay.json").tasks;
  const fresh=read(dir+"results.json").tasks;
  const queue:any[]=[];
  const seen=new Set<string>();
  function add(t:any,reason:string,ids:string[]) {
    const file=latest[t.task] ?? live.runs.find((r:any)=>r.task===t.task).receipt;
    const bytes=readFileSync(file);
    deepStrictEqual(hash(bytes),t.capture_sha256);
    const r=JSON.parse(bytes.toString());
    for (const id of ids) {
      const source=r.selectors.P14.response.sources.find((s:any)=>s.id===id);
      if (!source || seen.has(source.url)) continue;
      const row=t.rows.find((x:any)=>x.id===id);
      deepStrictEqual(hash(JSON.stringify([source.title,source.excerpt])),row.input_sha256);
      seen.add(source.url);
      queue.push({task:t.task,reason,book:r.catalog,source,label:row.label});
      return;
    }
  }
  for (const t of fresh) {
    const pick=(fn:(row:any)=>boolean)=>t.rows.filter(fn).map((row:any)=>row.id);
    for (const id of pick(r=>r.P15.selected&&!r.P14.selected)) add(t,"new",[id]);
    for (const id of pick(r=>r.P15.selected&&r.P14.selected)) add(t,"shared",[id]);
    for (const id of pick(r=>!r.P15.selected&&r.P14.selected)) add(t,"lost",[id]);
    add(t,"contrast",[...pick(r=>r.label==="no"),...pick(r=>r.label==="uncertain"),
      ...pick(r=>!r.P15.selected&&!r.P14.selected)]);
  }
  for (const [task,id] of plan.historical_pages) add(prior.find((t:any)=>t.task===task),"development",[id]);
  for (const d of read(dir+"archived-selection.json")) {
    const t=prior.find((t:any)=>t.task===d.task);
    for (const s of d.selected) if (!t.P14.final.includes(s.id)) add(t,"archive-gain",[s.id]);
  }
  ok(queue.length<=plan.budgets.page_read_attempts_max);
  const report:any[]=[];
  async function visit({task,reason,book,source,label}:any) {
    const path=folder+task+"-"+source.id+".json";
    if (collect) {
      const sourceToken=reader.issueToken(book.id,source);
      let data;
      try {
        ok(sourceToken);
        const {snapshotToken:_,...page}=await reader.read(book.id,{sourceToken});
        data={page};
      } catch(e) {
        data={error:e instanceof BookWebSourceError?e.code:"NO_READABLE_SOURCE"};
      }
      writeFileSync(path,JSON.stringify(data),{flag:"wx",mode:0o600});
    }
    const bytes=readFileSync(path), {page,error}=JSON.parse(bytes.toString());
    const row={task,id:source.id,reason,label,url:source.url,receipt_sha256:hash(bytes)};
    if (!page) return {...row,error};
    deepStrictEqual([page.bookId,page.sourceId,page.requestedUrl],[book.id,source.id,source.url]);
    const body=norm(page.text), snippet=norm(source.excerpt).replace(norm(source.title),"");
    return {...row,correspondence:excerptCheck(source,page),chars:page.text.length,truncated:page.truncated,title_in_text:body.includes(norm(book.title)),
      excerpt_overlap:overlap(snippet,body),text_sha256:hash(page.text)};
  }
  for (let i=0;i<queue.length;i+=3) report.push(...await Promise.all(queue.slice(i,i+3).map(visit)));
  writeFileSync(dir+"page-audit.json",JSON.stringify(report,null,2)+"\n");
  console.log(JSON.stringify({attempts:report.length,read:report.filter(x=>x.chars).length}));
}
main().catch(e=>{console.error(e);process.exitCode=1;});
