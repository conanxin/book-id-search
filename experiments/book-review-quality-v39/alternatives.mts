/** Auxiliary reads only. Never feed receipts or labels to the product. */
import {readFileSync, writeFileSync, existsSync, mkdirSync} from "node:fs";
import {resolve} from "node:path";
import {deepStrictEqual as eq, ok} from "node:assert";
import {execFileSync} from "node:child_process";
import {read, hash, dir, out, plan} from "./baseline.js";
import {reviewCopies,reviewAlternatives} from "../../apps/api/src/ai/book-web-review-duplicates.js";
import {createBookWebSourceReader, BookWebSourceError} from "../../apps/api/src/ai/book-web-source.js";
import {excerptCheck} from "../../apps/web/src/library/bookWebSourceOverlap.js";

const paths=read(out+"history.json"), extraDir=out+"alternative-reads/";
const collect=process.argv[2]==="--collect";
ok(collect || process.argv[2]==="--receipts");
const firstOnly=process.argv[3]==="--archive-only";
const reader=createBookWebSourceReader();
const file=(name:string)=>dir+name+".json";
const rows:any[]=[];
let requested=0;
const historic=(n:number)=>"experiments/book-review-quality-v"+(n-1)+"/";
const folder=(n:number)=>n===40?out:resolve(paths["p"+n]["P"+n+"-B1"],"../../..")+"/";
const failed=(s:string)=>["locked","intro","absent","placeholder","feed","navigation",
  "BOOK_SOURCE_TIMEOUT","BOOK_SOURCE_UNAVAILABLE","BOOK_SOURCE_UNREADABLE","BOOK_SOURCE_UNSUPPORTED",
  "BOOK_SOURCE_TOO_LARGE","BOOK_SOURCE_BLOCKED","NO_READABLE_SOURCE"].includes(s);
if(collect) mkdirSync(extraDir,{recursive:true});
const total=firstOnly?0:read(file("development")).pages+read(file("page-audit")).length;
for(const n of firstOnly?[39]:[39,40]){
  const tasks=read(historic(n)+"results.json").tasks;
  const original=read(historic(n)+"page-audit.json");
  const dev=n===40?[]:read(historic(n+1)+"development.json").rows;
  const root=folder(n);
  for(const batch of tasks){
    const task=batch.task;
    const bytes=readFileSync(root+"live/"+task+"/receipt.json");
    eq(hash(bytes),batch.capture_sha256);
    const r=JSON.parse(bytes.toString());
    const response=r.selectors["P"+n].response;
    const cards=response.sources;
    const old=dev.find((t:any)=>t.task===task);
    const selected:string[]=old?old.selected:batch.P40.final;
    const pool:string[]=old?old.model[0]?.ids??[]:batch.P40.first?.candidates??[];
    const choices:string[]=old?old.alternatives:response.reviewAlternativeIds??[];
    const manual=choices.filter(id=>!pool.includes(id));
    const optionsPool=cards.filter((s:any)=>pool.includes(s.id)||manual.includes(s.id));
    eq(choices,reviewAlternatives(optionsPool,selected,cards));
    const copies=old?old.copies:response.reviewCopies??[];
    eq(copies,reviewCopies(selected,cards.filter((c:any)=>!c.truncated)));
    const pages:any[]=[], grams=new Map<string,Set<string>>();
    async function audit(id:string) {
      const source=cards.find((s:any)=>s.id===id);
      const row=batch.rows.find((x:any)=>x.id===id);
      eq(hash(JSON.stringify([source.title,source.excerpt])),row.input_sha256);
      const key=task+"-"+id+".json";
      const earlier=original.find((a:any)=>a.task===task && a.id===id);
      const changed=old?.audit.find((a:any)=>a.id===id);
      const manualReceipt = old && !earlier && !changed
        ? read(historic(n)+"alternatives.json").rows.find((a:any)=>a.task===task)?.pages.find((a:any)=>a.id===id && !a.reused)
        : undefined;
      const late=old?read(historic(n)+"manual-leads.json").rows.find((a:any)=>a.task===task && a.id===id):undefined;
      const receipt=earlier??changed??manualReceipt??late;
      const path=(earlier?root+"pages/":changed?.priorFolder?root+changed.priorFolder+"/":changed?folder(n+1)+"development/":manualReceipt?root+"alternative-reads/":late?root+"manual-leads/":extraDir)+key;
      if(!receipt) {
        ok(!selected.includes(id) && (choices.includes(id)||copies.some((x:any)=>x.copyId===id)));
        ok(++requested<=24 && total+requested<=plan.budgets.page_read_attempts_max);
        if(collect && !existsSync(path)){
          const sourceToken=reader.issueToken(r.catalog.id,source);
          let data;
          try {
            ok(sourceToken);
            const {snapshotToken:_,...page}=await reader.read(r.catalog.id,{sourceToken});
            data={page};
          } catch(e){ data={error:e instanceof BookWebSourceError?e.code:"NO_READABLE_SOURCE"}; }
          writeFileSync(path,JSON.stringify(data),{mode:0o600,flag:"wx"});
        }
      }
      const raw=readFileSync(path);
      if(receipt) eq(hash(raw),receipt.receipt_sha256);
      const {page,error}=JSON.parse(raw.toString());
      if(page) eq([page.bookId,page.sourceId,page.requestedUrl],[r.catalog.id,id,source.url]);
      const state=page?excerptCheck(source,page):error;
      if(receipt) eq(state,receipt.correspondence??receipt.error??receipt.state);
      pages.push({id,url:source.url,label:row.label,state,reused:!!receipt,receipt_sha256:hash(raw)});
      if(state==="match" && row.label==="yes"){
        const text=execFileSync("python3",["-c","import sys,opencc;sys.stdout.write(opencc.OpenCC('t2s').convert(sys.stdin.read()))"],{input:page.text,encoding:"utf8"});
        const chars=[...text.replace(/[^\p{L}\p{N}]/gu,"")], result=new Set<string>();
        for(let i=0;i+24<=chars.length;i++) result.add(chars.slice(i,i+24).join(""));
        grams.set(id,result);
      }
    }
    for(const id of selected) await audit(id);
    const broken=pages.filter(p=>failed(p.state)).map(p=>p.id);
    const options=broken.length ? choices : [];
    for(const id of options) await audit(id);
    const mirrors=copies.filter((x:any)=>broken.includes(x.sourceId));
    for(const {copyId} of mirrors) await audit(copyId);
    const pairs:any[]=[];
    for(const [a,x] of grams) for(const [b,y] of grams) if(a<b){
      pairs.push({a,b,left:x.size,right:y.size,common:[...x].filter(z=>y.has(z)).length});
    }
    rows.push({task,selected,broken,pool,manual,choices,options,copies,mirrors,pages,pairs});
    if(broken.length) console.log(task,broken,options,pages.filter(p=>options.includes(p.id)).map(p=>[p.id,p.label,p.state]));
  }
}
if(!firstOnly){
  const result={task_id:plan.task_id,requested,rows};
  if(collect) writeFileSync(file("alternatives"),JSON.stringify(result,null,2)+"\n",{flag:"wx"});
  else eq(result,read(file("alternatives")));
}
