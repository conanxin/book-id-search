/** Changed discovery prompts. Development evidence only, no automatic retries. */
import {writeFileSync,readFileSync} from "node:fs";
import {resolve} from "node:path";
import {ok,deepStrictEqual as eq} from "node:assert";
import {dir,hash,out,read,plan,services} from "./baseline.js";
import {searchMiniMaxWeb} from "../../apps/api/src/ai/minimax-web-search.js";
import {chatCompletion} from "../../apps/api/src/ai/minimax.js";
import {createBookWebSourceReader,BookWebSourceError} from "../../apps/api/src/ai/book-web-source.js";
import {excerptCheck} from "../../apps/web/src/library/bookWebSourceOverlap.js";

const api=await services();
const reader=createBookWebSourceReader();
const root=resolve(read(out+"history.json").p37["P37-B1"],"../..");
const archive=read(dir+"../book-review-quality-v36/search-status.json");
const rows=[];
let attempts=0;
for (const task of ["P37-B1","P37-B2","P37-B4"]){
  const old=readFileSync(resolve(root,task,"receipt.json"));
  eq(hash(old),archive.runs.find((x:any)=>x.task===task).digest);
  const raw=JSON.parse(old.toString());
  const book=raw.catalog;
  let searches=0,selectors=0;
  const trail:any={task,prior:hash(old),prior_status:raw.searchClient.ok?"ok":raw.searchClient.status,
    prior_request:raw.searchHash,model_inputs:[],pages:[]};
  const store:any={};
  try{
    const response=await api.P38({
      isEnabled:()=>true,getCatalogDocument:async()=>book,
      search:async(messages,options)=>{
        trail.request=hash(JSON.stringify(messages));
        ok(trail.request!==raw.searchHash);
        eq(++searches,1);
        const res=await searchMiniMaxWeb(messages,options);
        trail.status=res.ok?"ok":res.status;
        if(res.ok){trail.queries=res.queries;store.search=res;}
        return res;
      },
      provider:async(messages,options)=>{
        ok(++selectors<=2);
        trail.model_inputs.push(JSON.parse(messages[1].content).candidateIds);
        return chatCompletion(messages,options);
      }
    }).research(book.id,{scope:plan.scope,question:plan.question});
    store.response=response;
    trail.source=response.source;
    trail.selected=response.citedSourceIds;
    trail.different_selections=response.otherSelectionIds??[];
    trail.cards=response.sources.map(s=>({id:s.id,url:s.url,input_sha256:hash(JSON.stringify([s.title,s.excerpt]))}));
    for(const id of response.citedSourceIds){
      ok(++attempts<=12);
      const s=response.sources.find(s=>s.id===id)!;
      const sourceToken=reader.issueToken(book.id,s);
      try{
        ok(sourceToken);
        const {snapshotToken:_,...page}=await reader.read(book.id,{sourceToken});
        store[id]=page;
        trail.pages.push({id,state:excerptCheck(s,page),chars:page.text.length,digest:hash(page.text)});
      }catch(e){trail.pages.push({id,state:e instanceof BookWebSourceError?e.code:"NO_READABLE_SOURCE"});}
    }
  }catch(e){trail.error=(e as {code?:string}).code??"INCOMPLETE";}
  eq(searches,1);
  const data=JSON.stringify(store);
  writeFileSync(out+task+"-rediscovery.json",data,{flag:"wx",mode:0o600});
  rows.push({...trail,searches,selectors,digest:hash(data)});
}
writeFileSync(dir+"rediscovery.json",JSON.stringify({task_id:plan.task_id,rows},null,2)+"\n",{flag:"wx"});
