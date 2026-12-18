/** Exploratory ONLY. Simulate counterfactual input spellings without changing
 * the application, URLs, labels, model results or pre-registered scores. */
import {readFileSync,writeFileSync} from "node:fs";
import {deepStrictEqual as eq,ok} from "node:assert";
import {execFileSync} from "node:child_process";
import {services,plan,hash,dir,out,read} from "./baseline.js";
const api=await services();
const tasks=read(dir+"results.json").tasks.slice(0,4);
const rows=[];
for(const [i,t] of tasks.entries()){
  const bytes=readFileSync(out+"live/"+t.task+"/receipt.json");
  eq(hash(bytes),t.capture_sha256);
  const r=JSON.parse(bytes.toString());
  const folded=JSON.parse(execFileSync("python3",["-c","import opencc,sys;sys.stdout.write(opencc.OpenCC('t2s').convert(sys.stdin.read()))"],
    {input:JSON.stringify(r.searchClient.results.map((s:any)=>[s.title,s.excerpt])),encoding:"utf8"}));
  const full=r.catalog.author.split("；")[0].replace(/^（.+?）/u,"").replace(/著$/u,"");
  const family=full.split("·").at(-1);
  const canonical=(s:string)=>s.replace(/[‧•・]/gu,"·")
    .replace(/哈克贝利·(?:芬恩|芬)历险记/gu,"哈克贝利·费恩历险记")
    .replace(/西西弗的神话/gu,"西西弗神话");
  const expand=(s:string)=>s.replace(new RegExp("(?<![·‧•・])"+family,"gu"),()=>full);
  for(const mask of [0,1,2,4,3,5,6,7]){
    const book=structuredClone(r.catalog), raw=structuredClone(r.searchClient);
    if(mask&1)book.author=book.author.split("；")[0];
    raw.results.forEach((s:any,j:number)=>{
      if(mask&2) [s.title,s.excerpt]=folded[j].map(canonical);
      if(mask&4) [s.title,s.excerpt]=[s.title,s.excerpt].map(expand);
    });
    const ids:string[]=[];
    const res=await api.P33({isEnabled:()=>true,getCatalogDocument:async()=>book,search:async()=>raw,
      provider:async m=>{
        ids.push(...JSON.parse(m[1].content).candidateIds);
        return {ok:true,model:"fixture",content:'{"sourceIds":[],"insufficientEvidence":true}'};
      }}).research(book.id,{scope:plan.scope,question:plan.question});
    eq(res.sources.map(s=>s.url),t.rows.map((x:any)=>x.url));
    if(!mask) eq(ids,t.P33.candidates);
    ok(t.task==="P33-B"+(i+1));
    rows.push({task:t.task,mask,ids,labels:ids.map(id=>t.rows.find((x:any)=>x.id===id).label)});
    if(ids.length)console.log(t.task,mask,ids);
  }
}
const report={task_id:plan.task_id,flags:{1:"first credit only",2:"t2s, dotted separator and title variants",4:"hypothetical full name substitution"},rows};
if(process.argv[2]==="--record")writeFileSync(dir+"spelling-check.json",JSON.stringify(report,null,2)+"\n",{flag:"wx"});
else eq(read(dir+"spelling-check.json"),report);
