/** Deliberately hard fixtures and archived pairs, independent of the new searches. */
import { deepStrictEqual as eq } from "node:assert";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { dir, out, hash, read, plan, services } from "./baseline.js";
import { assessBookReviewCandidate as candidate } from "../../apps/api/src/ai/book-web-review-candidate.js";
import { distinctReviewIds as distinct } from "../../apps/api/src/ai/book-web-review-duplicates.js";

async function main() {
  await services(process.argv[2]);
  const previous = (name:string) => import(pathToFileURL(resolve(out,"baseline/book-web-review-"+name+".ts")).href);
  const before = (await previous("candidate")).assessBookReviewCandidate as typeof candidate;
  const prior = (await previous("duplicates")).distinctReviewIds as typeof distinct;
  const checks:any[]=[];
  const book={title:"山城",author:"王海著",isbn:""};
  const review="王海写过另一部作品。作者从第一人称视角，阐释了时代变迁下普通人的命运与选择。";
  const cases:Record<string,string[]> = {
    ownership:["张宁的《山城》书评","张宁所著《山城》书评","读张宁的《山城》书评","小说家张宁《山城》书评","《山城》作者：张宁 书评","诗人张宁的《山城》书评"],
    adaptation:["电视剧","电影解说","改编版","电影解析","剧评","话剧版"],
    ratings:["评分及书评 4.6","给这本书评了 5.0","全部评分 74","用户评分：3.9","33条短评 最新","累计评分 9.0"],
    catalog:["索书号：I247","馆藏状态：可借","馆藏信息","借阅状态","借阅信息","馆藏地点"],
    retail:["立即购买","图书定价：25元","购书链接","立即下单","加入购物车","到手价"],
  };
  for (const [group,rows] of Object.entries(cases)) for (const [i,s] of rows.entries()) {
    const title = group==="ownership"?s:"《山城》"+(group==="adaptation"?s:"")+"书评";
    const excerpt = review+(group==="ownership"||group==="adaptation"?"":s);
    const run=(fn:typeof candidate)=>fn({title,excerpt},book).eligible;
    checks.push({id:group+"-"+(i+1),expected:false,P13:run(before),P14:run(candidate)});
  }
  const inputs=read(out+"history.json").p13;
  const archive=read("experiments/book-review-quality-v12/results.json").tasks;
  for (const [batch,a,b,duplicate] of [
    [4,4,5,true], [5,3,4,true], [6,1,8,true], [6,3,9,true],
    [4,2,6,false], [5,3,6,false], [6,1,3,false], [6,8,9,false],
  ] as const) {
    const task="P13-B"+batch;
    const raw=readFileSync(inputs[task]);
    eq(hash(raw),archive.find((t:any)=>t.task===task).capture_sha256);
    const sources=JSON.parse(raw.toString()).selectors.P13.response.sources;
    for (const ids of [["W"+a,"W"+b],["W"+b,"W"+a]]) {
      const expected = duplicate ? ids.slice(0,1) : ids;
      checks.push({id:[task,...ids].join("-"),expected,P13:prior(ids,sources),P14:distinct(ids,sources)});
    }
  }
  eq(checks.length,plan.challenge_cases);
  const failures=(p:string)=>checks.filter(x=>JSON.stringify(x.expected)!==JSON.stringify(x[p])).map(x=>x.id);
  const result={checks,P13_failures:failures("P13"),P14_failures:failures("P14")};
  console.log(result.P13_failures.length,result.P14_failures);
  writeFileSync(dir+"challenge.json",JSON.stringify(result,null,2)+"\n");
  eq(result.P14_failures,[]);
}
main().catch(e=>{console.error(e);process.exitCode=1;});
