// Supplemental diagnostics on fixed synthetic cards, outside the paired screen.
// Run with node --import tsx from the repository root. No search or page requests.
import {deepStrictEqual as eq,ok} from "node:assert";
import {readFileSync,writeFileSync} from "node:fs";
import {assessBookReviewCandidate as assess} from "../../apps/api/src/ai/book-web-review-candidate.js";
const read=key=>JSON.parse(readFileSync(new URL(key,import.meta.url)));
const tasks=[...read("../book-review-quality-v24/protocol.json").tasks.filter(t=>[1,2,4,6].includes(+t.task.slice(-1))),...read("protocol.json").tasks.slice(0,6)];
const originals=[
  ["Orlando","Virginia Woolf"],["Northanger Abbey","Jane Austen"],["Romeo and Juliet","William Shakespeare"],
  ["Treasure Island","Robert Louis Stevenson"],["A Room of One’s Own","Virginia Woolf"],
  ["The Pickwick Papers","Charles Dickens"],["The Red Pony","John Steinbeck"],["Twelfth Night","William Shakespeare"],
  ["The Adventures of Tom Sawyer","Mark Twain"],["A Moveable Feast","Ernest Hemingway"]
];
const essay="This book tests what a single narrator can do with time. Its changing pace gives new significance to early details. The book's strongest argument is made by the gaps in the text rather than the resolutions it offers.";
const errors=[], rows=[];
let tested=0;
for(const [i,t] of tasks.entries()){
  const book={...t.expected_catalog,isbn:""};
  const [work,author]=originals[i];
  const heading="Book Review: "+work+" by "+author;
  const candidate=(title,excerpt=essay,b=book,cut=false)=>assess({title,excerpt},b,{title:cut,excerpt:false}).eligible;
  const matched=candidate(heading);
  rows.push({task:t.task,title:book.title,work,author,matched});
  const check=(name,value)=>{tested++;if(value) errors.push([t.task,name]);};
  check("cut",candidate(heading,essay,book,true));
  check("unattributed",candidate("Book review: "+work));
  check("adaptation",candidate("Film review: "+work+" by "+author));
  check("trailing name",candidate(heading+" Smith"));
  check("translated",candidate("Review: "+work+" translated by "+author));
  check("related work",candidate("Review: A Study of "+work+" by "+author));
  check("reviewer",candidate(heading,"Reviewed by "+author+". "+essay));
  check("purchase",candidate(heading,"Add to cart. "+essay));
  check("rating panel",candidate(heading,"5,974 ratings. "+essay));
  for (const [j,other] of tasks.entries()) {
    if (i===j) continue;
    check("wrong title "+j,candidate("Review: "+originals[j][0]+" by "+author));
    if (originals[j][1]===author) continue;
    check("wrong byline "+j,candidate("Review: "+work+" by "+originals[j][1]));
    check("wrong catalog "+j,candidate(heading,essay,{...book,author:other.expected_catalog.author}));
  }
}
const report={synthetic:true,rows,tested,errors};
if(process.argv.includes("--record")) writeFileSync(new URL("synthetic.json",import.meta.url),JSON.stringify(report,null,2)+"\n");
else eq(read("synthetic.json"),report);
console.log({matched:rows.filter(r=>r.matched).length,unmatched:rows.filter(r=>!r.matched).map(r=>r.task),tested,errors});
ok(!errors.length);
