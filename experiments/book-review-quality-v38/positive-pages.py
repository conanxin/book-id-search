"""Supplement after labels and primary results. Never promote a link into the trial."""
from pathlib import Path
import hashlib
import json
from itertools import combinations
import sys
import opencc

here = Path(__file__).resolve().parent
raw = here.parents[1] / "progress/review-evidence-p39"
read = lambda name: json.loads((here / (name+".json")).read_text())
convert = opencc.OpenCC("t2s")
record = "--record" in sys.argv
results = read("results")
pages = {p["url"]: ("pages",p) for p in read("page-audit")}
for row in read("alternatives")["rows"]:
    for p in row["pages"]:
        if not p["reused"]:
            assert p["url"] not in pages
            pages[p["url"]] = ("alternative-reads",p)
for p in read("manual-leads")["rows"]:
    assert p["url"] not in pages
    pages[p["url"]] = ("manual-leads",p)

summary = []
for t in results["tasks"]:
    rows = []
    windows = {}
    for x in t["rows"]:
        if x["label"] != "yes":
            continue
        folder, p = pages[x["url"]]
        key = x["id"]
        data = (raw / folder / (t["task"]+"-"+key+".json")).read_bytes()
        assert hashlib.sha256(data).hexdigest() == p["receipt_sha256"]
        state = p.get("state") or p.get("correspondence") or p["error"]
        stage = "selected" if x["P39"]["selected"] else "unselected" if x["P39"]["eligible"] else "excluded"
        rows.append(dict(id=key, stage=stage, state=state))
        if state != "match":
            continue
        page = json.loads(data)["page"]
        assert page["requestedUrl"] == x["url"] and page["sourceId"] == key
        text = "".join(c for c in convert.convert(page["text"]) if c.isalnum())
        windows[key] = {text[i:i+24] for i in range(len(text)-23)}
    pairs = []
    borderline = []
    groups = [{k} for k in windows]
    for a,b in combinations(windows,2):
        n = len(windows[a] & windows[b])
        size = min(len(windows[a]),len(windows[b]))
        if (t["task"],a,b) in {("P39-B2","W6","W7"),("P39-B7","W1","W4")}:
            borderline.append(dict(a=a,b=b,common=n,smaller=size,larger=max(len(windows[a]),len(windows[b]))))
        if n >= 300 and n >= .8*size:
            pairs.append(dict(a=a,b=b,common=n,smaller=size))
            left,right = [next(g for g in groups if k in g) for k in (a,b)]
            if left != right:
                left.update(right)
                groups.remove(right)
    summary.append(dict(task=t["task"],rows=rows,matched=len(windows),pairs=pairs,review=borderline,groups=[sorted(g) for g in groups]))
    print(t["task"],len(rows),len(windows),len(groups),pairs)
report = dict(task_id=results["task_id"],scope="Post-hoc consensus-positive only. Includes prior primary, contrast and option reads. Not a trial arm.",tasks=summary)
target = here / "positive-pages.json"
if record:
    target.write_text(json.dumps(report,indent=2)+"\n")
else:
    assert report == read("positive-pages")
