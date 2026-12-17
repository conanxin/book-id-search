/** Offline extraction on identical public HTML bytes. Never submit a form. */
import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { deepStrictEqual, ok } from "node:assert";
import { createBookWebSourceReader } from "../../apps/api/src/ai/book-web-source.js";
import { excerptCheck } from "../../apps/web/src/library/bookWebSourceOverlap.js";
import { services, dir, out, read, hash, plan } from "./baseline.js";

async function main() {
  const parent = process.argv[2] || plan.parent_commit;
  await services(parent);
  const old = execFileSync("git", ["show", parent + ":apps/api/src/ai/book-web-source.ts"], { encoding:"utf8" });
  deepStrictEqual(hash(old),plan.reader_baseline_sha256);
  const path = resolve(out,"baseline/reader.ts");
  const parser = createRequire(resolve("apps/api/package.json")).resolve("parse5");
  writeFileSync(path,old.replaceAll('from "./','from "../../../apps/api/src/ai/')
    .replace('from "parse5"', 'from "' + pathToFileURL(parser).href + '"'));
  const prior = await import(pathToFileURL(path).href);
  const input = readFileSync(read(out + "history.json").p12["P12-B1"]);
  deepStrictEqual(hash(input),read("experiments/book-review-quality-v11/results.json").tasks[0].capture_sha256);
  const r = JSON.parse(input.toString());
  const source = r.selectors.P12.response.sources.find((s:any)=>s.id==="W5");
  const body = readFileSync(out + "development.html");
  deepStrictEqual(hash(body),plan.article_sha256);
  const norm = (s:string) => s.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu,"");
  const snippet = norm(source.excerpt).replace(norm(source.title),"");
  async function inspect(create:typeof createBookWebSourceReader) {
    let requests=0;
    const reader=create({fetchPage:async url=>{
      deepStrictEqual(url,source.url);
      requests++;
      return {finalUrl:url,contentType:"text/html",body,charset:"utf-8"};
    }});
    const result=await reader.read(r.catalog.id,{sourceToken:reader.issueToken(r.catalog.id,source)!});
    deepStrictEqual(requests,1);
    const text=norm(result.text);
    const covered=new Set<number>();
    let longest=0;
    for(let i=0;i<snippet.length;i++){
      let length=0;
      while(i+length<snippet.length && text.includes(snippet.slice(i,i+length+1))) length++;
      longest=Math.max(longest,length);
      if(length>=48) for(let j=i;j<i+length;j++) covered.add(j);
    }
    return {chars:result.text.length, sha256:hash(result.text), correspondence_with_new_ui:excerptCheck(source,result),
      longest_run:longest, covered_units:covered.size, truncated:result.truncated};
  }
  const report={task:"P12-B1",id:source.id,url:source.url,html_sha256:hash(body),snippet_units:snippet.length,
    P12:await inspect(prior.createBookWebSourceReader), P13:await inspect(createBookWebSourceReader)};
  ok(report.P13.longest_run>report.P12.longest_run);
  console.log(report);
  writeFileSync(dir+"article-comparison.json",JSON.stringify(report,null,2)+"\n");
}
main().catch(e=>{console.error(e);process.exitCode=1;});
