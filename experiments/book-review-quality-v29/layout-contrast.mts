import {readFileSync} from "node:fs";
import {deepStrictEqual as eq} from "node:assert";
import {createHash} from "node:crypto";
import {assessBookReviewCandidate as assess} from "../../apps/api/src/ai/book-web-review-candidate.js";
import {distinctReviewIds as unique} from "../../apps/api/src/ai/book-web-review-duplicates.js";
// Supplemental. Drop column markers in copies of the two previous negative cards.
// Exercise only original candidate IDs and the four-slot selection limit.
const root='progress/review-evidence-p30/';
const hist=JSON.parse(readFileSync(root+'history.json','utf8')).p29;
const prev=JSON.parse(readFileSync('experiments/book-review-quality-v28/results.json','utf8'));
const read=(n:number)=>{
 const t=prev.tasks[n-1], raw=readFileSync(hist[t.task]);
 eq(createHash("sha256").update(raw).digest('hex'),t.capture_sha256);
 return JSON.parse(raw.toString());
};
for(const [n,i,fields] of [[1,4,[/推荐理由:/gu,/外观颜值:/gu,/纸张|封面|印刷|精装|开本|平装|装帧/gu]],[5,2,[/出版时间|出版社/gu,/ISBN/giu,/评分\s*★+/gu,/内容简介/gu]]] as const){
 const r=read(n), c=r.selectors.P29.response.sources[i-1];
 const original=c.excerpt;
 for(let m=0;m<2**fields.length;m++){
  let excerpt=original;
  for (const [j,field] of fields.entries())if(m & (1<<j))excerpt=excerpt.replace(field,'');
  const verdict=assess({...c,excerpt},r.catalog);
  eq(verdict.genre.nonReviewTextSeen,m===0);
  eq(verdict.eligible,m!==0);
 }
}
for (const [n,ids] of [[5,["W5","W7","W11"]],[8,["W2","W5","W8","W9","W11"]]] as const){
 const r=read(n), cards=r.selectors.P29.response.sources, frozen=JSON.stringify(cards);
 let count=0;
 function check(order:string[]){
  if(order.length){
   const result=unique(order,cards);
   const group=order.filter(id=>["W2","W8","W9"].includes(id));
   const expected=n===5 ? order.filter(id=>id!=="W11"||!order.includes("W5"))
    : order.filter(id=>!group.includes(id)||id===group[0]);
   eq(result,expected);
   count++;
  }
  if(order.length===4)return;
  for(const id of ids) if(!order.includes(id)) check([...order,id]);
 }
 check([]);
 eq(JSON.stringify(cards),frozen);
 console.log(r.catalog.title,count,'ordered proposals');
}
