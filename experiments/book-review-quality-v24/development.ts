/** Paired primary and supplementary decisions for five development batches. */
import { deepStrictEqual as eq, ok } from "node:assert";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { chatCompletion, isAiEnabled, resolveMiniMaxConfig } from "../../apps/api/src/ai/minimax.js";
import { createBookWebSourceReader, BookWebSourceError } from "../../apps/api/src/ai/book-web-source.js";
import { excerptCheck } from "../../apps/web/src/library/bookWebSourceOverlap.js";
import { dir, out, hash, read, services, plan } from "./baseline.js";

async function main() {
  const collect = process.argv[2] === "collect";
  const api = await services();
  const root = out + "development/";
  const paths=read(out+"history.json");
  const runs = read(out + "live/launcher-receipt.json").runs;
  eq(runs.length, plan.tasks.length);
  // Charge an absent receipt at the maximum possible cost.
  const used = runs.reduce((sum: number, r: any) => sum + (r.receipt ? read(r.receipt).counts.selector : 2), 0);
  if (collect) mkdirSync(root);
  const config = collect ? resolveMiniMaxConfig() : undefined;
  if (collect) ok(config && isAiEnabled());
  const reader = createBookWebSourceReader();
  const rows = [];
  let calls = 0, pages = 0;
  for (const task of plan.development_tasks as string[]) {
    const stage=task.split("-")[0];
    const version=Number(stage.slice(1))-1;
    const history=read("experiments/book-review-quality-v"+version+"/results.json").tasks.find((r:any)=>r.task===task);
    const bytes=readFileSync(paths[stage.toLowerCase()][task]);
    eq(hash(bytes),history.capture_sha256);
    const raw=JSON.parse(bytes.toString());
    const requests:any[]=[];
    let searchHash="";
    const pair:any={};
    for (const version of ["P24","P25"] as const) {
      let index=0;
      pair[version]=await api[version]({
        isEnabled:()=>true,getCatalogDocument:async()=>raw.catalog,
        search:async messages=>{
          const digest=hash(JSON.stringify(messages));
          if (version==="P24") searchHash=digest;
          else eq(digest,searchHash);
          return structuredClone(raw.searchClient);
        },
        provider:async (messages,options)=>{
          const digest=hash(JSON.stringify(messages));
          const ids=JSON.parse(messages[1].content).candidateIds;
          const slot=index++;
          if(version==="P25" && slot===0) {
            eq(digest,requests[0].digest);
            return requests[0].result;
          }
          eq(slot,version==="P24"?0:1);
          eq(ids.length,1);
          const path=root+task+"-call"+slot+".json";
          ok(++calls+used<=plan.budgets.selection_requests_max);
          if(collect && config) {
            let result;
            try {
              const r=await chatCompletion(messages,{...options,config});
              result=r.ok?{ok:true,content:r.content}:{ok:false,status:r.status};
            } catch {result={ok:false,status:502};}
            writeFileSync(path,JSON.stringify({digest,result,model:config.model}),{mode:0o600,flag:"wx"});
          }
          const receipt=read(path);
          eq(receipt.digest,digest);
          let proposed=null;
          if(receipt.result.ok) try {
            const x=JSON.parse(receipt.result.content).sourceIds;
            if(Array.isArray(x)&&x.every(i=>/^W[0-9]+$/.test(i))) proposed=x;
          } catch { /* Invalid replies stay unverified. */ }
          requests.push({...receipt,ids,proposed});
          return receipt.result;
        },
      }).research(raw.catalog.id,{scope:plan.scope,question:plan.question});
      eq(index,requests.length);
    }
    const response=pair.P25, previous=pair.P24.citedSourceIds;
    eq(response.sources,pair.P24.sources);
    eq(response.sources.map((s:any)=>s.url),raw.selectors[stage].response.sources.map((s:any)=>s.url));
    const selected:string[]=response.citedSourceIds;
    eq(selected.slice(0,previous.length),previous);
    ok(requests.length>=1 && requests.length<=2);
    const candidates=requests.flatMap(x=>x.ids);
    eq(new Set(candidates).size,candidates.length);
    if(requests.length===2) eq(previous,requests[0].ids);
    ok(selected.every((id,i)=>requests[i].ids.includes(id)&&requests[i].proposed?.includes(id)));
    const model=requests.map(({digest,model,proposed,ids,result})=>({digest,model,proposed,ids,ok:result.ok}));
    const status=response.source;
    const audit = [];
    for (const id of selected) {
      const source = response.sources.find((s:any)=>s.id===id)!;
      const file = root+task+"-"+id+".json";
      ok(++pages<=10);
      if (collect) {
        const sourceToken = reader.issueToken(raw.catalog.id,source);
        ok(sourceToken);
        let data;
        try {
          const {snapshotToken:_,...page} = await reader.read(raw.catalog.id,{sourceToken});
          data={page};
        } catch(e) {
          data={error:e instanceof BookWebSourceError?e.code:"NO_READABLE_SOURCE"};
        }
        writeFileSync(file,JSON.stringify(data),{mode:0o600,flag:"wx"});
      }
      const bytes=readFileSync(file);
      const {page,error}=JSON.parse(bytes.toString());
      if (page) eq([page.sourceId,page.requestedUrl],[source.id,source.url]);
      audit.push({id, url:source.url, selected:selected.includes(id), receipt_sha256:hash(bytes),
        ...(page ? {correspondence:excerptCheck(source,page),chars:page.text.length,
          truncated:page.truncated,text_sha256:hash(page.text)} : {error})});
    }
    rows.push({task,original:history.capture_sha256,previous,searchHash,
      candidates,model,status,selected,audit});
  }
  const report = {task_id:plan.task_id, calls,pages,rows};
  if (collect) writeFileSync(dir+"development.json",JSON.stringify(report,null,2)+"\n",{flag:"wx"});
  else eq(report,read(dir+"development.json"));
  console.log("Development selections and pages verified", calls,pages);
}
main().catch(()=>{console.error("DEVELOPMENT_CHECK_INCOMPLETE");process.exitCode=1;});
