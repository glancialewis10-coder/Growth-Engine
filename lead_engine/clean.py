"""Quality rules applied after reading the pages: wrong headcounts, false signals, junk names, duplicates, branch offices.
A city's hand checks live in reviews/<city>.json and always win. Other cities simply have no such file."""
import json, re
from collections import Counter
from pathlib import Path
from urllib.parse import urlparse

NOT_NAMES = {"unsere","unser","standorte","read","more","dein","profil","one","unity","von","trockenbau","investor","relations","die","unternehmensgruppe","anlagenbau","kontakt","registergericht","news","aktuelle","presse","karriere","compliance","nachhaltigkeit","sustainability","transparenzbericht","geschäftsführer","geschäftsführerin","geschäftsführung","verwertung","verwertungsexperte","raum","elektronik","straße","strasse","verwaltungs","deutschland","telefon","handelsregister","amtsgericht","impressum","sitz"}
CUSTOMER = re.compile(r"\bbis (?:zu )?\d|sehr zufrieden|für über|kategorie|plattform für|zugreifen|partnerfirmen|arbeiteten bereits|\b(?:1[5-9]\d\d)\s+mitarbeiter", re.I)
WORDS = dict(zip("zwei drei vier fünf sechs sieben acht neun zehn zwölf".split(), (2,3,4,5,6,7,8,9,10,12)))
SITES = re.compile(r"(\d{1,3}|" + "|".join(WORDS) + r")\s*\+?\s*(?:bundesweiten\s+|deutschen\s+)?(?:Standorte?n?|Niederlassungen|Offices|Beratungsstellen|locations)\b", re.I)

WIDE = re.compile(r"weltweit|worldwide|ländern|countries|europaweit|deutschlandweit|bundesweit|in deutschland|in europa|\busa\b|china|singapore|gruppe zählt|gruppe in zahlen|300\.000", re.I)

def person(name):
    if not name or "\n" in name: return False
    w = [x for x in re.split(r"[\s.\-]+", name) if x and x.lower() not in ("dr", "prof", "dipl", "ing", "von", "van", "de", "der", "betriebswirtin")]
    return len(w) >= 2 and all(len(x) > 2 and x.lower() not in NOT_NAMES and not re.search(r"(str|straße|gmb|platz)$", x.lower()) for x in w)

def host(r): return urlparse(r.get("website") or "").netloc.replace("www.", "")

def clean(rows, city):
    codes = [re.search(r"\b(\d{5})\b", (r.get("address") or {}).get("value", "")) for r in rows]
    prefix = {p for p, n in Counter(m[1][:2] for m in codes if m).most_common(4) if n >= len(rows) * .08}
    f = Path(__file__).parent / "reviews" / f"{city.lower()}.json"
    review = json.loads(f.read_text()) if f.exists() else {}
    seen, out, dropped = set(), [], []
    for r in rows:
        v = review.get(r["name"], {})
        if v.get("drop"): dropped.append((r["name"], v["drop"])); continue
        h = host(r)
        if h and h in seen: dropped.append((r["name"], "duplicate website")); continue
        if h: seen.add(h)
        s = r.get("staff")
        if s and CUSTOMER.search(s["quote"]): r["staff"] = s = None
        if (r.get("contact") or {}).get("name") and not person(r["contact"]["name"]): r["contact"] = None
        m = r.get("move")
        if m and (m["value"].lower() == "neubau" or not re.search(r"(?:firmensitz|hauptsitz|standort|büro|zentrale|ziehen)", m["quote"], re.I)): r["move"] = None
        a = r.get("office_hr_ad")
        if a and re.search(r"ausbildung|kauf(?:mann|frau|leute)", a["title"], re.I): r["office_hr_ad"] = None
        for k in ("openings", "staff", "contact", "move", "office_hr_ad", "food", "address", "canteen", "industry", "outreach"):
            if k in v: r[k] = v[k]
        pc = re.search(r"\b(\d{5})\b", (r.get("address") or {}).get("value", ""))
        r["local"] = v.get("local", not pc or not prefix or pc[1][:2] in prefix)
        s = r.get("staff")
        if s:
            n = SITES.search(s["quote"]); n = n and (WORDS.get(n[1].lower()) or int(n[1]))
            if n and n > 1 and v.get("staff") is None: s["on_site"], s["basis"] = round(s["value"] / n), f"company total divided by {n} sites"
            elif s["scope"] == "site": s["on_site"], s["basis"] = s["value"], "stated for this site"
            elif WIDE.search(s["quote"]) or s["value"] > 5000: s["on_site"], s["basis"] = None, f"only a wider total is published ({s['value']})"
            elif r["local"]: s["on_site"], s["basis"] = s["value"], "company total, head office here"
            else: s["on_site"], s["basis"] = None, "branch size unknown"
            if s["on_site"] is None and r["local"] and s["value"] >= 500 and h and h.split(".")[0] in (r.get("address") or {}).get("source", ""):
                s["at_least_50"], s["basis"] = True, f"head office here; 50+ is likely, but only the wider total of {s['value']} is published"
        r["checked_by_hand"] = bool(v); r["note"] = v.get("note", "")
        out.append(r)
    return out, dropped
