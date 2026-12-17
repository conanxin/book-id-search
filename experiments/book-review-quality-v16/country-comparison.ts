/** Post-hoc: does changing only the catalog country spelling in the
 * baseline recover the same candidate set? No live calls or new labels. */
import { deepStrictEqual as eq } from "node:assert";
import { readFileSync } from "node:fs";
import { out, dir, hash, plan, read, services } from "./baseline.js";

async function main() {
  const api=await services(process.argv[2]);
  const tags:Record<string,string>={"苏联":"苏","俄罗斯":"俄","法国":"法","日本":"日"};
  for (const t of read(dir+"results.json").tasks) {
    const bytes=readFileSync(out+"live/"+t.task+"/receipt.json");
    eq(hash(bytes),t.capture_sha256);
    const {catalog,searchClient}=JSON.parse(bytes.toString());
    const author=catalog.author.replace(/^（(苏联|俄罗斯|法国|日本)）/u,
      (_:string,name:string)=>"（"+tags[name]+"）");
    if (author===catalog.author) continue;
    let candidates:string[]=[];
    await api.P16({
      getCatalogDocument:async()=>({...catalog,author}),isEnabled:()=>true,
      search:async()=>structuredClone(searchClient),
      provider:async messages=>{
        candidates=JSON.parse(messages[1].content).candidateIds;
        return {ok:true,model:"fixture",content:'{"sourceIds":[],"insufficientEvidence":true}'};
      },
    }).research(catalog.id,{scope:plan.scope,question:plan.question});
    console.log(t.task,"P16 (short tag)",candidates,"P17 (original)",t.P17.candidates);
    eq(candidates,t.P17.candidates);
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
