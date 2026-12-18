/** Sensitivity to surname substitution on historic books. Synthetic metadata
 * only. A returned candidate is a risk signal, not a false recommendation. */
import {deepStrictEqual as eq} from "node:assert";
import {readFileSync,writeFileSync} from "node:fs";
import {dir,out,hash,read,services,plan} from "./baseline.js";

const api=await services();
const baseline=read(dir+"probe.json").batches;
const paths=read(out+"history.json"), rows=[];
for(let n=18; n<=38; n++){
  const archive=read("experiments/book-review-quality-v"+(n-1)+"/results.json");
  for(const t of archive.tasks){
    const bytes=readFileSync(paths["p"+n][t.task]);
    eq(hash(bytes),t.capture_sha256);
    const r=JSON.parse(bytes.toString());
    const match=/^([（(][^()（）]{1,6}[）)]) *(\p{Script=Han}{1,8}(?:·\p{Script=Han}{1,8}){1,3})著(?:[;；]|$)/u.exec(r.catalog.author);
    if(!match)continue;
    const family=match[2].replace(/原$/u,"").split("·").at(-1)!;
    const fake=["卡洛","阿诺","彼得","安东"].find(x=>!JSON.stringify(r.catalog).includes(x) && !JSON.stringify(r.searchClient).includes(x));
    if(!fake)throw Error(t.task);
    const author=match[1]+fake+"·"+family+(match[2].endsWith("原")?"原著":"著");
    const test=async(policy:"P38"|"P39",substitute=author)=>{
      const ids:string[]=[];
      await api[policy]({isEnabled:()=>true,getCatalogDocument:async()=>({...r.catalog,author:substitute,isbn:""}),
        search:async()=>structuredClone(r.searchClient),
        provider:async m=>{
          ids.push(...JSON.parse(m[1].content).candidateIds);
          return {ok:true,model:"fixture",content:'{"sourceIds":[],"insufficientEvidence":true}'};
        }
      }).research(r.catalog.id,{scope:plan.scope,question:plan.question});
      return ids;
    };
    const P38=await test("P38"),P39=await test("P39");
    const preserved=author+r.catalog.author.slice(r.catalog.author.split(/[;；]/)[0].length);
    const keepOthers=preserved===author?P39:await test("P39",preserved);
    const real=baseline.find((b:any)=>b.task===t.task).after.filter((id:string)=>t.rows.find((x:any)=>x.id===id).label==="yes");
    const shared=real.filter((id:string)=>P39.includes(id));
    rows.push({task:t.task,positions:t.rows.length,author,P38,P39,keepOthers,real,shared});
    if(P38.length||P39.length)console.log(t.task,r.catalog.title,author,P38.join(),"=>",P39.join());
  }
}
const totals={books:rows.length,positions:rows.reduce((s,r)=>s+r.positions,0),
  P38:rows.flatMap(r=>r.P38).length,P39:rows.flatMap(r=>r.P39).length,
  real:rows.flatMap(r=>r.real).length,shared:rows.flatMap(r=>r.shared).length,keepOthers:rows.flatMap(r=>r.keepOthers).length,
  new:rows.flatMap(r=>r.P39.filter(id=>!r.P38.includes(id))).length};
console.log(totals);
const report={task_id:plan.task_id,totals,rows};
const name=dir+"surname-history.json";
if(process.argv[2]==="--record")writeFileSync(name,JSON.stringify(report,null,2)+"\n",{flag:"wx"});
else eq(read(name),report);
