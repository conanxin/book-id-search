// Supplementary diagnostics, kept outside both policy scores.
import {readFileSync} from "node:fs";
import {deepStrictEqual as eq,ok} from "node:assert";
const read=name=>JSON.parse(readFileSync(new URL(name+".json",import.meta.url)));
const archive=read("../book-review-quality-v36/protocol");
const r=read("rediscovery").rows, leads=read("manual-leads").rows;
const isbn=read("shared-isbn");
eq(isbn.query,archive.tasks[0].expected_catalog.isbn);
eq(isbn.pages.map(p=>p.page),[1,2,3,4,5]);
eq(isbn.pages.reduce((n,p)=>n+p.exact,0),100);
eq(isbn.exact_ids,100);
eq(isbn.exact_titles,98);
ok(isbn.examples.every(x=>x.isbn===isbn.query));
eq(new Set(isbn.examples.map(x=>x.title)).size,4);
eq(r.map(d=>d.cards.length),[12,12,12]);
eq(r[0].different_selections,["W2","W3","W5","W6","W8","W9","W10"]);
eq(r[1].prior_status,400);
ok(r[2].queries.some(q=>q.includes("Cakes and Ale")));
ok(r.every(d=>d.status==="ok" && d.source==="insufficient_sources" && !d.model_inputs.length && !d.selected.length));
eq(leads.length,10);
for(const page of leads){
  const batch=r.find(x=>x.task===page.task);
  if(!batch) {
    eq(page.task,"P37-B5");
    const c=read("../book-review-quality-v36/results").tasks.find(x=>x.task===page.task).rows.find(x=>x.id===page.id);
    eq([c.input_sha256,c.url],[page.card,page.url]);
  }else{
    const c=batch.cards.find(x=>x.id===page.id);
    eq([c.input_sha256,c.url],[page.card,page.url]);
  }
}
eq(leads.filter(p=>p.state==="match").map(p=>p.task+"-"+p.id),["P37-B4-W2","P37-B4-W3","P37-B4-W8","P37-B2-W3"]);
const dev=read("development").rows;
const b=dev.find(t=>t.task==="P37-B7");
eq(b.candidates,["W2","W5","W9"]);
eq(b.alternatives,["W2"]);
eq(read("history-pairs").changed.map(p=>[p.task,p.pair]),[["P37-B6",["W2","W6"]]]);
const a=read("alternatives"),h=a.rows.find(t=>t.task==="P37-B6");
eq(h.mirrors,[{sourceId:"W2",copyId:"W6"}]);
eq(h.pages.map(p=>p.state),["NO_READABLE_SOURCE","BOOK_SOURCE_TIMEOUT","BOOK_SOURCE_TIMEOUT"]);
eq(read("fresh-pairs").changed,[]);
const taskSet=read("results").tasks;
const cases=read("next-cases");
for(const c of cases){
  const card=taskSet.find(x=>x.task===c.task).rows.find(x=>x.id===c.id);
  eq(c.label,card.label);ok(c.note.length>0);
}
eq(new Set(cases.map(x=>x.task+x.id)).size,cases.length);
console.log("Post-trial checks",leads.length,"regression cards",cases.length);
