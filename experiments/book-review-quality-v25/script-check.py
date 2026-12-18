"""Sensitivity check only. Apply OpenCC t2s BEFORE P26 window comparison.
No web access. Requires ignored local page snapshots for --record.
"""
from pathlib import Path
from itertools import combinations
from collections import Counter
import hashlib,json,sys
e=Path(__file__).resolve().parent
p=e.parents[1]/'progress/review-evidence-p26/pages'
load=lambda name:json.loads((e/(name+'.json')).read_text())
audit=load("page-audit")
summary=load("page-summary")
record="--record" in sys.argv
if record:
 from opencc import OpenCC
 t2s=OpenCC("t2s")
else:
 saved=load("script-check")
def grams(text):
 s=''.join(c for c in text if c.isalpha() or c.isdecimal())
 return {s[i:i+24] for i in range(len(s)-23)}
rows=[]
totals=Counter()
for t in summary['tasks']:
 task=t["task"]
 ids=[a['id'] for a in audit if a['task']==task and a["reason"]!="contrast" and a["label"]=="yes" and a.get("correspondence")=="match"]
 sets={}
 if record:
  for i in ids:
   b=(p/(task+'-'+i+'.json')).read_bytes()
   assert hashlib.sha256(b).hexdigest()==next(a['receipt_sha256'] for a in audit if a['task']==task and a['id']==i)
   sets[i]=grams(t2s.convert(json.loads(b)['page']['text']))
 links=[]
 for a,b in combinations(ids,2):
  if record: l,r,c=len(sets[a]),len(sets[b]),len(sets[a]&sets[b])
  else:
   old=saved['pairs'][len(rows)]
   l,r,c=old['left'],old['right'],old['common']
  assert 0<=c<=min(l,r)
  same=c>=300 and c>=.8*min(l,r)
  if same:links.append((a,b))
  rows.append(dict(task=task,a=a,b=b,left=l,right=r,common=c,same=same))
 for v in ['P25','P26']:
  groups={i:i for comp in t[v]['independent'] for i in comp}
  for a,b in links:
   if a not in groups or b not in groups:continue
   old=groups[b]
   groups={k:groups[a] if x==old else x for k,x in groups.items()}
  totals[v]+=len(set(groups.values()))
result=dict(method="post-hoc OpenCC t2s, distinct windows of 24 characters, 300 common and 80% of smaller set",totals=dict(totals),pairs=rows)
if record:(e/'script-check.json').write_text(json.dumps(result,indent=2)+'\n')
else:assert result==saved
print(totals)
for row in rows:print(row)
