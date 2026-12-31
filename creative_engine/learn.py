"""Feedback loop: ad results in, decisions and the next briefs out.
Usage: python -m creative_engine.learn results.csv   (columns: id, spend, impressions, clicks, leads)"""
import csv, json, sys
from collections import defaultdict
from pathlib import Path
RULES = {"target_cost_per_lead": 170, "min_impressions": 1000, "min_ctr": 0.004}
def decide(r, k=RULES):
    s, i, c, l = float(r["spend"]), int(r["impressions"]), int(r["clicks"]), int(r["leads"])
    if l >= 2 and s / l <= k["target_cost_per_lead"]: return "scale", f"{l} leads at €{s/l:.0f} each"
    if l == 0 and s >= 2 * k["target_cost_per_lead"]: return "stop", f"€{s:.0f} spent and no lead"
    if i >= k["min_impressions"] and c / i < k["min_ctr"]: return "stop", f"only {c/i:.2%} clicked"
    if i < k["min_impressions"]: return "wait", f"{i} views, too few to judge"
    return "keep", f"{c/i:.2%} clicked, {l} lead(s)"
def learn(results, made):
    by = {m["id"]: m for m in made}; out = [{**by[int(r["id"])], "decision": d, "why": w, "spend": float(r["spend"]), "leads": int(r["leads"])} for r in results for d, w in [decide(r)]]
    seen = {(m["angle"], m["persona"], m["format"]) for m in made}; personas = sorted({m["persona"] for m in made}); nxt = []
    for w in sorted((o for o in out if o["decision"] == "scale"), key=lambda o: o["spend"] / o["leads"]):
        for f in ("static", "carousel", "video"):                       # same angle and person, new format
            if (w["angle"], w["persona"], f) not in seen: nxt.append(dict(angle=w["angle"], persona=w["persona"], format=f, because=f"#{w['id']} works: {w['why']}")); seen.add((w["angle"], w["persona"], f))
        for p in personas:                                             # same angle, new person
            if (w["angle"], p, w["format"]) not in seen: nxt.append(dict(angle=w["angle"], persona=p, format=w["format"], because=f"#{w['id']} works for {w['persona']}")); seen.add((w["angle"], p, w["format"])); break
    return out, nxt[:10]
if __name__ == "__main__":
    made = json.loads((Path(__file__).parent / "index.json").read_text()); out, nxt = learn(list(csv.DictReader(open(sys.argv[1], encoding="utf-8-sig"))), made)
    for o in out: print(f"#{o['id']:>2} {o['decision'].upper():5} {o['angle']} / {o['persona']} / {o['format']}: {o['why']}")
    print("\nNext briefs"); [print(f"- {n['angle']} / {n['persona']} / {n['format']}  ({n['because']})") for n in nxt]
