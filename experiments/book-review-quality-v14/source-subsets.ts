/** Deterministic service contract exercise. No model, catalog or network calls. */
import { deepStrictEqual as eq, ok } from "node:assert";
import { BOOK_WEB_RESEARCH_LIMITS, createBookWebResearchService } from "../../apps/api/src/ai/book-web-research.js";

const catalog = { id:"10000001_000000000001", title:"河流史", author:"王海著", publisher:"测试出版社",
  year:2020, isbn:"9787208171336", pages:300 };
const ids = Array.from({length:BOOK_WEB_RESEARCH_LIMITS.SOURCES},(_,i)=>"W"+(i+1));

async function check(mask:number) {
  const candidates = ids.filter((_,i)=>mask & (1<<i));
  const results = ids.map(id=>({
    title:candidates.includes(id) ? "读《河流史》" : "图书馆目录",
    excerpt:candidates.includes(id) ? "王海通过一手材料研究航运。"+id : "EXCLUDED_INSTRUCTION_"+id,
    url:"https://example.test/"+id, pageAge:null,
  }));
  const rejected = ids.find(id=>!candidates.includes(id));
  const last = candidates.at(-1);
  let calls = 0;
  const service = createBookWebResearchService({
    isEnabled:()=>true, getCatalogDocument:async()=>catalog,
    search:async()=>({ok:true,queries:["河流史 王海"],searchCalls:1,results}),
    issueSourceReadToken:(_,s)=>"private-"+s.id,
    provider:async messages=>{
      calls++;
      const input=JSON.parse(messages[1].content);
      eq(input.candidateIds,candidates);
      eq(input.sources.map((s:any)=>s.id),candidates);
      eq(input.sources.map((s:any)=>s.excerpt),results.filter((_,i)=>candidates.includes(ids[i])).map(x=>x.excerpt));
      ok(!/EXCLUDED_INSTRUCTION|private-/.test(messages[1].content));
      // Simulate a selector that also proposes an existing but ineligible card.
      const sourceIds = rejected ? [rejected,last] : [last];
      return {ok:true,model:"fixture",content:JSON.stringify({sourceIds,insufficientEvidence:false})};
    },
  });
  const r = await service.research(catalog.id,{scope:"direct_book_review",question:"查找本书书评"});
  eq(calls,last ? 1 : 0);
  eq(r.source,last ? "web_research" : "insufficient_sources");
  eq(r.citedSourceIds,last ? [last] : []);
  eq(r.sources.map(s=>[s.id,s.url,s.readToken]),ids.map((id,i)=>[id,results[i].url,"private-"+id]));
}
async function main() {
  eq(ids.length,12);
  for (let mask=0; mask<2**ids.length; mask++) await check(mask);
  console.log("Verified",2**ids.length,"candidate subsets across",ids.length,"cards");
}
main().catch(error=>{console.error(error);process.exitCode=1;});
