"""Recompute reported counts from the tracked evidence. Python 3 and Node.js only."""
import json
from pathlib import Path
import subprocess

here = Path(__file__).resolve().parent
root = here.parents[1]


def read(name):
    return json.loads((here / (name + ".json")).read_text(encoding="utf-8"))


for program in ("verify", "check-status", "verify-stages", "rating-summary",
                "check-alternatives", "development-overlap", "further-reading", "outcomes"):
    subprocess.run(["node", str(here / (program + ".mjs"))], check=True, cwd=root)

plan = read("protocol")
fresh = read("results")["tasks"]
cards = {(t["task"], r["id"]): r for t in fresh for r in t["rows"]}
positives = {key for key, r in cards.items() if r["label"] == "yes"}
audit = read("page-audit")
manual = read("manual-leads")["rows"]
extra = read("alternatives")
pages = list(audit)
for row in extra["rows"]:
    for p in row["pages"]:
        if row["task"].startswith("P40-") and not p["reused"]:
            pages.append(dict(p, task=row["task"]))
pages += manual
seen = {}
for p in pages:
    key = p["task"], p["id"]
    assert key not in seen and p["url"] == cards[key]["url"]
    seen[key] = p.get("state") or p.get("correspondence") or p["error"]
assert positives <= set(seen)
assert all((p["task"], p["id"]) in positives for p in manual)
reads = len(audit) + read("development")["pages"] + extra["requested"] + len(manual)
assert reads <= plan["budgets"]["page_read_attempts_max"]
report = read("positive-pages")
assert [t["task"] for t in report["tasks"]] == [t["task"] for t in fresh]
for t in report["tasks"]:
    title = t["task"]
    ids = {i for task, i in positives if task == title}
    assert len(ids) == len(t["rows"]) and ids == {p["id"] for p in t["rows"]}
    for p in t["rows"]:
        key = title, p["id"]
        state = cards[key]["P40"]
        assert p["stage"] == ("selected" if state["selected"] else "unselected" if state["eligible"] else "excluded")
        assert p["state"] == seen[key]
    matched = {i for i in ids if seen[title, i] == "match"}
    assert t["matched"] == len(matched)
    groups = [{i} for i in matched]
    for edge in t["pairs"]:
        assert edge["common"] >= max(300, 0.8 * edge["smaller"])
        a, b = [next(g for g in groups if edge[k] in g) for k in ("a", "b")]
        if a != b:
            a.update(b)
            groups.remove(b)
    assert sorted(sorted(g) for g in groups) == sorted(t["groups"])

cases = read("next-cases")
keys = {(c["task"], c["id"]) for c in cases}
assert len(keys) == len(cases)
for case in cases:
    key = case["task"], case["id"]
    assert case["label"] == cards[key]["label"] and case["note"].strip()
assert set(cards) == keys
history = [t for v in range(17, 39)
           for t in read("../book-review-quality-v" + str(v) + "/results")["tasks"]]
for label, tasks in (("fresh", fresh), ("history", history)):
    stats = read(label + "-pairs")
    assert stats["batches"] == len(tasks)
    assert stats["pairs"] == sum(len(t["rows"]) * (len(t["rows"]) - 1) // 2 for t in tasks)
    for x in stats["changed"]:
        assert x["P39"] != x["P40"]
        ids = {c["id"] for c in next(t for t in tasks if x["task"] == t["task"])["rows"]}
        assert len(set(x["pair"])) == 2 and set(x["pair"]) <= ids
        for policy in ("P39", "P40"):
            assert len(x[policy]) == 2
            for case in x[policy]:
                assert set(case["kept"] + case["mirrors"]) <= set(x["pair"])
                assert not (set(case["kept"]) & set(case["mirrors"]))

hist = read("surname-history")
s = hist["rows"]
totals = {k: sum(len(r[k]) for r in s) for k in ("P39", "P40", "keepOthers", "real", "shared")}
totals.update(books=len(s), positions=sum(r["positions"] for r in s),
              new=sum(len(set(r["P40"]) - set(r["P39"])) for r in s))
assert totals == hist["totals"]
assert len({r["task"] for r in s}) == len(s)
for r in s:
    assert r["positions"] == len(next(t for t in history if t["task"] == r["task"])["rows"])
    assert set(r["shared"]) == set(r["P40"]) & set(r["real"])
control = read("additional-controls")
assert control["batches"] == read("replay")["summary"]["batches"] + len(fresh)
assert control["positions"] == read("replay")["summary"]["sources"] + len(cards)
for policy in ("P39", "P40"):
    assert control["leaks"][policy] == 0
    assert control["swaps"][policy] == len(cards) * (len(plan["tasks"]) - 1)
trials = read("surname-fresh")["trials"]
assert {(r["task"], r["retained"]) for r in trials} == {
    (t["task"], retained) for t in fresh[:4] for retained in (False, True)}
for r in trials:
    assert r["positions"] == sum(t == r["task"] for t, _ in cards)
    assert not r["P39"] and not r["P40"]
print("P40 evidence verified.", len(cases), "controls,", reads, "new page attempts.")

# A useful upper bound with the candidate set fixed. This uses hindsight only.
for stage in ("selected", "eligible", "any"):
    groups, books = 0, 0
    for t in report["tasks"]:
        def admitted(i):
            return stage == "any" or cards[t["task"], i]["P40"][stage]
        count = sum(any(admitted(i) for i in group) for group in t["groups"])
        groups += count
        books += bool(count)
    print("Matched positive components, including", stage, groups, "across", books, "books")
