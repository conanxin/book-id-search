"""Post-hoc excerpt overlap, never an input to recommendation or page scores."""
from hashlib import sha256
from itertools import combinations
from pathlib import Path
import sys, json, opencc

here = Path(__file__).resolve().parent
raw = here.parents[1] / "progress/review-evidence-p39/live"
results = json.loads((here / "results.json").read_text())
converter = opencc.OpenCC("t2s")
report = dict(task_id=results["task_id"], pairs=0, overlaps=[])

def grams(card):
    s = "".join(c for c in converter.convert(card["excerpt"]) if c.isalnum())
    return {s[i:i+24] for i in range(len(s)-23)}

for task in results["tasks"]:
    data = (raw / task["task"] / "receipt.json").read_bytes()
    assert sha256(data).hexdigest() == task["capture_sha256"]
    cards = json.loads(data)["selectors"]["P39"]["response"]["sources"]
    windows = [(c["id"], grams(c)) for c in cards]
    for (a, x), (b, y) in combinations(windows, 2):
        report["pairs"] += 1
        common = len(x & y)
        if common >= 120 and common >= 0.5 * min(len(x), len(y)):
            report["overlaps"].append(dict(task=task["task"], a=a, b=b, left=len(x), right=len(y), common=common))
            print(task["task"], a, b, common, len(x), len(y))

dest = here / "snippet-overlap.json"
if "--record" in sys.argv:
    with dest.open("x") as f:
        f.write(json.dumps(report, indent=2) + "\n")
else:
    assert json.loads(dest.read_text()) == report
