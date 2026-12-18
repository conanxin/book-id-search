// Post-freeze offline comparison. Includes ineligible cards. No model calls.
import {readFileSync,writeFileSync} from 'node:fs';
import {deepStrictEqual as eq} from 'node:assert';
import {createHash} from 'node:crypto';
import {distinctReviewIds as now} from '../../apps/api/src/ai/book-web-review-duplicates.js';
import {distinctReviewIds as old} from '../../progress/review-evidence-p30/baseline/book-web-review-duplicates.js';
const dir='progress/review-evidence-p30/',base='experiments/book-review-quality-v';
const read=(p)=>JSON.parse(readFileSync(p,"utf8"));
const digest=(s)=>createHash('sha256').update(s).digest('hex');
const paths=read(dir+'history.json');
let positions=0,batches=0,pairs=0,oldPairs=0,newPairs=0;
const changed=[];
for(let n=18;n<=29;n++){
  for(const t of read(base+(n-1)+'/results.json').tasks) {
    const raw=readFileSync(paths['p'+n][t.task]);
    eq(digest(raw),t.capture_sha256);
    const r=JSON.parse(raw.toString());
    const cards=r.selectors['P'+n].response.sources;
    batches++;positions+=cards.length;
    for(const [i,a] of cards.entries()){
      eq(digest(JSON.stringify([a.title,a.excerpt])),t.rows[i].input_sha256);
      for(const b of cards.slice(i+1)){
        pairs++;
        const ids=[a.id,b.id];
        const before=old(ids,cards), after=now(ids,cards);
        if(before.length===1)oldPairs++;
        if(after.length===1)newPairs++;
        if(before.length!==after.length){
          const reverse=now([b.id,a.id],cards);
          changed.push({task:t.task,ids,before,after,reverse});
          eq(after.length,1);
          eq(reverse.length,1);
        }
      }
    }
  }
}
const result={batches,positions,pairs,oldPairs,newPairs,changed};
const out=base+'29/pair-audit.json';
if(process.argv[2]==="--record") writeFileSync(out, JSON.stringify(result,null,2)+"\n",{flag:"wx"});
else eq(result,read(out));
console.log(batches,positions,pairs,oldPairs,newPairs,changed.length);
