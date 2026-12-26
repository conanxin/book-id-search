/** Post-screen tests only, using native search receipts, no network or label changes. */
import {deepStrictEqual as eq,ok} from "node:assert";
import {writeFileSync,readFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {read,hash,dir,plan,out,services} from "./baseline.js";
const {tasks}=read(dir+"results.json");
function batch(n:number) {
  const task="P32-B"+n;
  const bytes=readFileSync(out+"live/"+task+"/receipt.json");
  eq(hash(bytes),tasks.find((t:any)=>t.task===task).capture_sha256);
  return JSON.parse(bytes.toString());
}
const api=await services();
const r=batch(3),target=r.selectors.P32.response.sources[8];
eq(target.id,"W9");
const cases=[];
for(const version of ["P31","P32"] as const) {
  for(const [author,mask] of [[r.catalog.author,false],["鲁迅著",false],["鲁迅著",true]] as [string,boolean][]){
    const raw=structuredClone(r.searchClient);
    const item=raw.results.find((v:any)=>v.url===target.url);
    eq(item.excerpt.split("鲁迅").length,2);
    if(mask)item.excerpt=item.excerpt.replace("鲁迅","某人");
    const ids:string[]=[];
    await api[version]({isEnabled:()=>true,getCatalogDocument:async()=>({...r.catalog,author,isbn:""}),
      search:async()=>raw,provider:async m=>{
        ids.push(...JSON.parse(m[1].content).candidateIds);
        return {ok:true,model:"fixture",content:'{"sourceIds":[],"insufficientEvidence":true}'};
      }}).research(r.catalog.id,{scope:plan.scope,question:plan.question});
    eq(ids,author==="鲁迅著"&&!mask?["W9"]:[]);
    cases.push({version,author,mask,ids});
  }
}
const pairs=[];
for(const [n,ids] of [[3,[2,4,8]],[4,[4,7,8]],[5,[5,10]],[8,[3,8,9]]] as [number,number[]][]){
  const cards=batch(n).selectors.P32.response.sources;
  const normalized=ids.map(i=>{
    const card=cards[i-1];
    const body=card.excerpt.replace(card.title,"");
    const text=execFileSync("python3",["-c","import sys,opencc;sys.stdout.write(opencc.OpenCC('t2s').convert(sys.stdin.read()))"],{input:body,encoding:"utf8"});
    const characters=[...text.replace(/[^\p{L}\p{N}]/gu,"")];
    return new Set(Array.from({length:Math.max(0,characters.length-23)},(_,i)=>characters.slice(i,i+24).join("")));
  });
  for(const [i,x] of normalized.entries())for(const [j,y] of normalized.entries())if(j>i){
    const common=[...x].filter(s=>y.has(s)).length;
    ok(x.size&&y.size);
    pairs.push({task:"P32-B"+n,left:"W"+ids[i],right:"W"+ids[j],common,smaller:Math.min(x.size,y.size)});
  }
}
const report={task_id:plan.task_id,task:"P32-B3",id:"W9",url:target.url,cases,pairs};
const path=dir+"citation-controls.json";
if(process.argv[2]==="--record")writeFileSync(path,JSON.stringify(report,null,2)+"\n",{flag:"wx"});
else eq(read(path),report);
console.log(cases,pairs.map(p=>[p.task,p.left,p.right,Math.round(p.common/p.smaller*100)]));
