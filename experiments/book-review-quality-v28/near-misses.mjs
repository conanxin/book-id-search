// Post-freeze stress tests on the ten new development candidates.
// Uses local receipts and the baseline module materialized by evaluate.ts.
import {readFileSync} from 'node:fs';
import {deepStrictEqual as eq} from 'node:assert';
import {assessBookReviewCandidate as assess} from '../../apps/api/src/ai/book-web-review-candidate.js';
import {assessBookReviewCandidate as prior} from '../../progress/review-evidence-p29/baseline/book-web-review-candidate.js';
import {createHash} from 'node:crypto';
const p='progress/review-evidence-p29/', e='experiments/book-review-quality-v28/';
const read=(s)=>JSON.parse(readFileSync(s,"utf8"));
const probe=read(e+'probe.json'),path=read(p+'history.json').p28;
const history=read(e+'replay.json').changed;
let total=0;const matches=[];
for(const b of probe.batches.filter(x=>x.task.startsWith("P28-"))){
 if(!b.after.some(id=>!b.before.includes(id)))continue;
 const raw=readFileSync(path[b.task]);
 eq(createHash('sha256').update(raw).digest('hex'),history.find(t=>t.task===b.task).capture_sha256);
 const r=JSON.parse(raw.toString());
 for (const id of b.after.filter(i=>!b.before.includes(i))){
  const card=r.selectors.P28.response.sources.find(c=>c.id===id);
  const src=r.searchClient.results.find(s=>s.url===card.url);
  const cut={title:src.title.trim().replace(/\s+/g," ").length>card.title.length,excerpt:src.excerpt.trim().length>card.excerpt.length};
  const bk=r.catalog;
  eq(assess(card,bk,cut).eligible,true);
  const name=bk.author.split(/[;；]/)[0];
  const wrong=name.includes("·")?name.replace(/）[^·]+·/,"）艾伦·"):("高"+name.slice(1));
  eq(wrong===name,false);
  const tests=[
   ["same end",{...bk,author:wrong,isbn:""},card,cut],
   ["translation",{...bk,author:name.replace(/著$/,"译"),isbn:""},card,cut],
   ["subtitle",{...bk,title:bk.title+"：一部回忆录",isbn:""},card,cut],
   ["truncated heading",bk,card,{...cut,title:true}],
   ["movie",bk,{...card,title:"电影影评 "+card.title},cut],
   ["retail",bk,{...card,excerpt:"立即下单 购买 商品详情。"+card.excerpt},cut],
  ];
  for(const [tag,book,c,flags] of tests){
    total++;
    if(assess(c,book,flags).eligible)matches.push([b.task,id,tag,prior(c,book,flags).eligible]);
  }
 }
}
console.log({total,matches});
eq(total,60);
eq(matches,[]);
