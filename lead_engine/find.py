"""Find companies: federal job board for employers, OpenStreetMap for websites."""
import base64, os, re, statistics
from urllib.parse import urlparse
from . import http

BA = "https://rest.arbeitsagentur.de/jobboerse/jobsuche-service"
BA_HEADERS = {"X-API-Key": "jobboerse-jobsuche", "User-Agent": http.UA}
PLATFORMS = ("stepstone", "indeed", "linkedin", "xing", "monster", "softgarden", "personio", "join.com", "jobs.", "karriere.at", "kimeta", "stellenanzeigen", "arbeitsagentur", "hokify", "talention", "workday", "smartrecruiters", "facebook", "northdata", "kununu", "wlw.de", "firmenwissen", "dnb.com", "meinestadt", "gelbeseiten", "11880", "wikipedia")

def key(name):
    n = name.lower().replace("&", " ")
    n = re.sub(r"\b(gmbh|mbh|ag|se|kg|kgaa|ohg|co|e\.?v|ug|gruppe|group|deutschland|holding|haftungsbeschränkt)\b|[^\wäöüß ]", " ", n)
    return re.sub(r"\s+", " ", n).strip()

def excluded(name, s):
    return any(x in name.lower() + " " for x in s["exclude_names"])

def job_ads(city, radius, s, log):
    ads = {}
    for what in s["searches"]:
        for pg in (1, 2):
            r = http.request("GET", f"{BA}/pc/v4/app/jobs", headers=BA_HEADERS, params={
                "angebotsart": 1, "was": what, "wo": city, "umkreis": radius, "page": pg, "size": 100,
                "pav": "false", "zeitarbeit": "false", "veroeffentlichtseit": 90})
            if r.status_code != 200:
                log(f"  job board answered {r.status_code} for '{what}' page {pg}"); break
            batch = r.json().get("stellenangebote") or []
            for a in batch: ads[a["refnr"]] = a
            if len(batch) < 100: break
        log(f"  {what}: {len(ads)} ads so far")
    return list(ads.values())

def job_detail(refnr):
    code = base64.b64encode(refnr.encode()).decode()
    try:
        r = http.request("GET", f"{BA}/pc/v4/jobdetails/{code}", headers=BA_HEADERS)
        return r.json() if r.status_code == 200 else {}
    except Exception:
        return {}

def ad_link(refnr): return f"https://www.arbeitsagentur.de/jobsuche/jobdetail/{refnr}"

def group(ads, s):
    out = {}
    for a in ads:
        name = (a.get("arbeitgeber") or "").strip()
        k = key(name)
        if not k or excluded(name, s): continue
        c = out.setdefault(k, {"key": k, "name": name, "ads": []})
        c["ads"].append(a)
    return out

def osm_websites(ads, radius, log):
    pts = [(a["arbeitsort"]["koordinaten"]["lat"], a["arbeitsort"]["koordinaten"]["lon"]) for a in ads
           if (a.get("arbeitsort") or {}).get("koordinaten")]
    if not pts: return {}
    lat, lon = statistics.median(p[0] for p in pts), statistics.median(p[1] for p in pts)
    around = f"(around:{radius * 1000},{lat},{lon})"
    q = f'[out:json][timeout:60];(nwr{around}[name][office][website];nwr{around}[name][office]["contact:website"];nwr{around}[name][industrial][website];nwr{around}[name][man_made=works][website];);out tags;'
    try:
        r = http.request("POST", "https://overpass-api.de/api/interpreter", data={"data": q}, headers={"User-Agent": http.UA}, timeout=90)
        found = {}
        for e in r.json()["elements"]:
            t = e["tags"]; found[key(t["name"])] = t.get("website") or t.get("contact:website")
        log(f"  OpenStreetMap: {len(found)} office websites"); return found
    except Exception as e:
        log(f"  OpenStreetMap unavailable ({type(e).__name__}); continuing without it"); return {}

def usable(url, name=None):
    if not url: return None
    if not url.startswith("http"): url = "https://" + url
    host = urlparse(url).netloc.lower()
    if not host or any(p in host for p in PLATFORMS): return None
    if name:
        flat = re.sub(r"[^a-z0-9]", "", host.translate(str.maketrans({"ä": "a", "ö": "o", "ü": "u"})))
        words = [re.sub(r"[^a-z0-9]", "", w.replace("ä", "ae").replace("ö", "oe").replace("ü", "ue").replace("ß", "ss")) for w in key(name).split()]
        if not any(len(w) >= 3 and w in flat for w in words[:2]): return None
    return f"https://{host}"

def website(c, detail, osm, city):
    """Cheapest source first. A search hit must share a word with the company name."""
    for url, how, n in ((detail.get("arbeitgeberdarstellungUrl"), "job board employer page", None),
                        (osm.get(c["key"]), "OpenStreetMap", None),
                        (c["ads"][0].get("externeUrl"), "job ad link", c["name"])):
        u = usable(url, n)
        if u: return u, how
    k = os.environ.get("FIRECRAWL_API_KEY")
    if k:
        try:
            r = http.request("POST", "https://api.firecrawl.dev/v1/search", headers={"Authorization": f"Bearer {k}"},
                             json={"query": f"{c['name']} {city} Impressum", "limit": 5})
            for hit in r.json().get("data") or []:
                u = usable(hit.get("url"), c["name"])
                if u: return u, "web search"
        except Exception: pass
    return None, None
