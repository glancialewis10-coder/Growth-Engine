"""City in, ranked companies out.   python -m lead_engine.run --city Nürnberg --radius 25"""
import argparse, csv, json, os, sys
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import date, datetime, timezone
from pathlib import Path
from . import find, enrich, http
from .clean import clean
from .score import score

HERE = Path(__file__).parent
def log(m): print(m, flush=True)

def build(c, osm, city, s, today):
    ads = sorted(c["ads"], key=lambda a: a.get("aktuelleVeroeffentlichungsdatum") or "", reverse=True)
    hr = next((a for a in ads if any(w in (a.get("titel") or a.get("beruf") or "").lower() for w in s["office_hr_titles"])), None)
    chosen = ([hr] if hr else []) + [a for a in ads if a is not hr][:2]
    details = [find.job_detail(a["refnr"]) for a in chosen]
    ads_text = [(find.ad_link(a["refnr"]), enrich.text_links((d.get("stellenangebotsBeschreibung") or "").replace("*", ""))[0]) for a, d in zip(chosen, details)]
    if any(d.get("istArbeitnehmerUeberlassung") for d in details): return None  # temp agency
    site, how = find.website(c, details[0] if details else {}, osm, city, log)
    docs = enrich.pages(site) if site else []
    alltext = docs + ads_text
    listed, own_hr = enrich.careers(docs, s["office_hr_titles"])
    out = {"key": c["key"], "name": c["name"], "city": city, "website": site, "website_found_by": how,
           "address": enrich.address(docs, ads, (osm.get(c["key"]) or {}).get("address")), "staff": enrich.staff(alltext, city), "industry": enrich.industry(docs, ads_text, s),
           "canteen": enrich.canteen(alltext), "contact": enrich.contact(docs, ads_text), "food": enrich.food(alltext), "move": enrich.move(docs, today.year),
           "openings": max(len(ads), listed), "found_by": "job board" if ads else "OpenStreetMap", "pages_read": len(docs), "checked_at": datetime.now(timezone.utc).isoformat(timespec="seconds")}
    if hr: out["office_hr_ad"] = {"title": hr.get("titel") or hr.get("beruf"), "date": hr.get("aktuelleVeroeffentlichungsdatum") or today.isoformat(), "source": find.ad_link(hr["refnr"])}
    elif own_hr: out["office_hr_ad"] = {"title": own_hr[0], "date": None, "source": own_hr[1]}
    return out

def rank(rows, s, today):
    order = {"target": 0, "canteen alternative": 1, "branch office": 2, "check headcount": 3, "too small": 4}
    return sorted((score(r, s, today) for r in rows), key=lambda r: (order[r["list"]], -r["score"], -len(r["signals"]), -((r["staff"] or {}).get("on_site") or 0), r["name"]))

def write(rows, out, city):
    out.mkdir(parents=True, exist_ok=True); slug = find.key(city).replace(" ", "-")
    (out / f"{slug}.json").write_text(json.dumps(rows, ensure_ascii=False, indent=1))
    g = lambda r, f, k="value": (r.get(f) or {}).get(k, "")
    with open(out / f"{slug}.csv", "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f); w.writerow(["Rank", "Company", "Score", "List", "Signals", "Website", "Address", "Staff on site (estimate)", "How estimated", "Staff source", "Industry", "Canteen", "Canteen source", "Contact", "Contact role", "Contact source", "Job ad", "Job ad date", "Job ad link", "Openings", "Score breakdown", "Checked by hand", "Note"])
        for i, r in enumerate(rows, 1):
            w.writerow([i, r["name"].strip(), r["score"], r["list"], "; ".join(r["signals"]), r["website"], g(r, "address"), g(r, "staff", "on_site") or ("50+" if g(r, "staff", "at_least_50") else ""), g(r, "staff", "basis"), g(r, "staff", "source"), g(r, "industry"), g(r, "canteen"), g(r, "canteen", "source"), g(r, "contact", "name"), g(r, "contact", "role"), g(r, "contact", "source"), g(r, "office_hr_ad", "title"), g(r, "office_hr_ad", "date"), g(r, "office_hr_ad", "source"), r["openings"], "; ".join(f"{l['part']} {l['points']}/{l['max']}" for l in r["score_lines"]), "yes" if r.get("checked_by_hand") else "", r.get("note", "")])
    return slug

def push(rows):
    """Updates facts and scores only. Stage and notes edited by people are never sent, so never overwritten."""
    url, k = os.environ.get("SUPABASE_URL"), os.environ.get("SUPABASE_SERVICE_KEY")
    if not (url and k): log("No database keys set: CSV and JSON only"); return
    body = [{"city": r["city"], "key": r["key"], "name": r["name"], "website": r["website"], "score": r["score"], "list": r["list"], "signals": r["signals"], "facts": r, "checked_at": r["checked_at"]} for r in rows]
    r = http.request("POST", f"{url}/rest/v1/companies?on_conflict=city,key", json=body, headers={"apikey": k, "Authorization": f"Bearer {k}", "Prefer": "resolution=merge-duplicates"})
    r.raise_for_status(); log(f"Saved {len(rows)} companies to the CRM")

def main(argv=None, today=None):
    a = argparse.ArgumentParser(); a.add_argument("--city", required=True); a.add_argument("--radius", type=int, default=25); a.add_argument("--out", default="output"); a = a.parse_args(argv)
    s, today = json.loads((HERE / "settings.json").read_text()), today or date.today()
    log(f"1/4 Finding employers within {a.radius} km of {a.city}")
    try: ads = find.job_ads(a.city, a.radius, s, log)
    except find.Refused as e: log(f"STOPPED: {e}"); return 1
    groups = find.group(ads, s)
    if not groups: log("No companies found. The job board may be down or changed."); return 1
    log(f"2/4 {len(groups)} companies from {len(ads)} ads. Looking up websites")
    osm = find.map_offices(a.city, a.radius, log)
    hrw = s["office_hr_titles"]
    pick = sorted(groups.values(), key=lambda c: (any(w in (x.get("titel") or x.get("beruf") or "").lower() for x in c["ads"] for w in hrw), len(c["ads"])), reverse=True)[:s["max_companies_to_enrich"]]
    extra = [{"key": k, "name": o["name"], "ads": []} for k, o in osm.items()
             if k and k not in groups and o["type"] not in s["map_office_types_skipped"] and not find.excluded(o["name"], s)][:s["max_map_offices"]]
    pick += extra
    log(f"3/4 Reading public pages of {len(pick)} companies ({len(extra)} from the map). This is the slow part")
    rows = []
    def one(c):
        try: return build(c, osm, a.city, s, today)
        except Exception as e: log(f"  skipped {c['name']}: {type(e).__name__}: {e}")
    with ThreadPoolExecutor(16) as ex:
        for i, f in enumerate(as_completed([ex.submit(one, c) for c in pick]), 1):
            r = f.result()
            # map offices are kept only when their own site confirms the size; most are too small
            if r and (r["found_by"] == "job board" or (r["staff"] or {}).get("value", 0) >= s["min_staff"]): rows.append(r); log(f"  {i}/{len(pick)}  {r['name']}")
            elif i % 50 == 0: log(f"  {i}/{len(pick)}")
    rows, dropped = clean(rows, a.city)
    for name, why in dropped: log(f"  removed {name}: {why}")
    rows = rank(rows, s, today)
    slug = write(rows, Path(a.out), a.city); push(rows)
    fit = sum(r["list"] in ("target", "canteen alternative") and ((r["staff"] or {}).get("at_least_50") or ((r["staff"] or {}).get("on_site") or 0) >= s["min_staff"]) for r in rows); two = sum(len(r["signals"]) >= 2 for r in rows)
    log(f"4/4 Done. {len(rows)} ranked, {fit} local with an estimated 50+ staff on site, {two} with two or more signals, {sum(bool(r['website']) for r in rows)} websites found -> {a.out}/{slug}.csv")
    for i, r in enumerate(rows[:60], 1): log(f"{i:>3} {r['score']:>3} {r['list'][:8]:<8} {r['name'][:42]:<42} staff {(r['staff'] or {}).get('on_site') or '?'} canteen {r['canteen']['value']} | {', '.join(r['signals'])}")
    if fit < 50: log("NOTE: fewer than 50 confirmed fits. Raise the radius or max_companies_to_enrich.")
    return 0

if __name__ == "__main__": sys.exit(main())
