/** Descriptive availability of the current failures' hosts on the preceding
 * six trials. Restrict to first-screen URLs in either arm and count each once.
 * No page loads or host-based policy changes. */
import {readFileSync,writeFileSync} from "node:fs";
import {deepStrictEqual as eq} from "node:assert";
const file=name=>new URL(name+".json",import.meta.url);
const read=name=>JSON.parse(readFileSync(file(name)));
const host=x=>new URL(x.url).hostname;
const selected=n=>read("../book-review-quality-v"+(n-1)+"/page-audit").filter(p=>p.reason!=="contrast");
const current=selected(36);
const history=[...new Map([30,31,32,33,34,35].flatMap(selected).filter(p=>!current.some(r=>r.url===p.url)).map(p=>[p.url,p])).values()];
function states(pages,h){
  const counts={};
  for(const page of pages.filter(p=>host(p)===h)){
    const state=page.correspondence??page.error;
    counts[state]=(counts[state]??0)+1;
  }
  return counts;
}
const rows=[...new Set(current.filter(x=>x.correspondence!=="match").map(host))].sort()
 .map(h=>({host:h,prior:states(history,h),current:states(current,h)}));
const result={task_id:read("protocol").task_id,rows};
if(process.argv[2]==="--record")writeFileSync(file("reader-hosts"),JSON.stringify(result,null,2)+"\n",{flag:"wx"});
else eq(read("reader-hosts"),result);
console.log(JSON.stringify(rows));
