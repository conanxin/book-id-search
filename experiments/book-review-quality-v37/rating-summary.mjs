// Never substitute the additional classification for the original trial.
import {readFileSync} from "node:fs";
import {deepStrictEqual as eq,ok} from "node:assert";
const read=name=>JSON.parse(readFileSync(new URL(name+".json",import.meta.url)));
const labels=read("labels-frozen"),extra=read("supplement"),fresh=read("results");
eq(labels.task_id,extra.task_id);
eq(extra.rows.map(r=>r.task),labels.second.filter(t=>t.status==="bad_format").map(t=>t.task));
const completed=new Map();
for(const r of labels.second){
  const group=extra.rows.find(x=>x.task===r.task);
  if(group) eq([...group.keys].sort(),[...r.keys].sort());
  const keys=group?.keys??r.keys;
  if(r.status!=="complete" && !group?.votes)continue;
  if(group)eq(group.votes.length,keys.length);
  for(const [i,k] of keys.entries()){
    const [a,b]=labels.items.find(x=>x.input_sha256===k).votes;
    const v=group?group.votes[i]:b;
    ok(["yes","no","uncertain"].includes(v));
    completed.set(k,{same:a===v,extra:!!group,label:a===v?a:"uncertain"});
  }
}
for(const mode of ["primary","additional","combined"]){
  const pairs=[...completed.values()].filter(x=>mode==="combined"||x.extra===(mode==="additional"));
  const same=pairs.filter(x=>x.same).length;
  const counts=Object.fromEntries(["yes","no","uncertain"].map(k=>[k,pairs.filter(x=>x.label===k).length]));
  console.log(mode,{pairs:pairs.length,same,differ:pairs.length-same,counts});
}
for(const t of fresh.tasks) {
  const changed=t.rows.filter(x=>x.label!==completed.get(x.input_sha256)?.label && x.P38.selected).map(x=>x.id);
  console.log(t.task,t.rows.length,"selected with different or missing supplemental assessment",changed);
}
