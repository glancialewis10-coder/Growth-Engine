"""Find companies: federal job board for employers, OpenStreetMap for websites."""
import base64, os, re, threading, time
from urllib.parse import urlparse
from . import http

BA = "https://rest.arbeitsagentur.de/jobboerse/jobsuche-service"
BA_HEADERS = {"X-API-Key": "jobboerse-jobsuche", "Accept": "application/json", "User-Agent": http.UA}
PLATFORMS = ("stepstone", "indeed", "linkedin", "xing", "monster", "softgarden", "personio", "join.com", "jobs.", "karriere.at", "kimeta", "stellenanzeigen", "arbeitsagentur", "hokify", "talention", "workday", "smartrecruiters", "facebook", "northdata", "kununu", "wlw.de", "firmenwissen", "dnb.com", "meinestadt", "gelbeseiten", "11880", "wikipedia")

def key(name):
    n = name.lower().replace("&", " ")
    n = re.sub(r"\b(gmbh|mbh|ag|se|kg|kgaa|ohg|co|e\.?v|ug|gruppe|group|deutschland|holding|haftungsbeschränkt)\b|[^\wäöüß ]", " ", n)
    return re.sub(r"\s+", " ", n).strip()

def excluded(name, s):
    return any(x in name.lower() + " " for x in s["exclude_names"])

class Refused(Exception): pass

def normal(j, city):
    """Version 6 field names -> the short form the rest of the engine uses."""
    places = [l.get("adresse") or {} for l in j.get("stellenlokationen") or []]
    here = next((p for p in places if (p.get("ort") or "").lower().startswith(city.lower())), places[0] if places else {})
    street = " ".join(str(here[k]) for k in ("strasse", "hausnummer") if here.get(k))
    return {"refnr": j["referenznummer"], "arbeitgeber": j.get("firma") or "", "titel": j.get("stellenangebotsTitel") or j.get("hauptberuf") or "",
            "aktuelleVeroeffentlichungsdatum": (j.get("datumErsteVeroeffentlichung") or j.get("aenderungsdatum") or "")[:10],
            "arbeitsort": {"strasse": street, "plz": here.get("plz"), "ort": here.get("ort")}}

def job_ads(city, radius, s, log):
    ads = {}
    for what in s["searches"]:
        for pg in (1, 2):
            r = http.request("GET", f"{BA}/pc/v6/jobs", headers=BA_HEADERS, params={
                "angebotsart": 1, "was": what, "wo": city, "umkreis": radius, "page": pg, "size": 100,
                "pav": "false", "zeitarbeit": "false", "veroeffentlichtseit": 28})
            if r.status_code in (401, 403): raise Refused(f"The job board refused the request ({r.status_code}). Its address or rules have probably changed.")
            if r.status_code != 200: log(f"  job board answered {r.status_code} for '{what}' page {pg}"); break
            batch = r.json().get("ergebnisliste") or []
            for j in batch:
                if j.get("referenznummer"): ads[j["referenznummer"]] = normal(j, city)
            time.sleep(0.4)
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

def map_offices(city, radius, log):
    """Offices and works on OpenStreetMap that publish a website: {company key: {name, website, type, address}}."""
    place = city.replace('"', "")
    near = f"(around.c:{radius * 1000})"
    q = f'[out:json][timeout:60];node[place~"^(city|town)$"][name="{place}"]->.c;(nwr{near}[name][office][website];nwr{near}[name][office]["contact:website"];nwr{near}[name][industrial][website];nwr{near}[name][man_made=works][website];);out tags;'
    try:
        r = http.request("POST", "https://overpass-api.de/api/interpreter", data={"data": q}, headers={"User-Agent": http.UA}, timeout=90)
        found = {}
        for e in r.json()["elements"]:
            t = e["tags"]; found.setdefault(key(t["name"]), {"name": t["name"].strip(), "website": t.get("website") or t.get("contact:website"), "type": t.get("office") or "industrial", "address": f"{t.get('addr:street', '')} {t.get('addr:housenumber', '')}, {t.get('addr:postcode', '')} {t.get('addr:city', '')}".strip(" ,")})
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

_lock, _last, _warned = threading.Lock(), [0.0], []

def guess(c):
    """Try the obvious address and accept it only if the page or its legal notice states the full company name."""
    from . import enrich
    words = [re.sub(r"[^a-z0-9-]", "", w.replace("ä", "ae").replace("ö", "oe").replace("ü", "ue").replace("ß", "ss")) for w in c["key"].split()]
    words = [w for w in words if w]
    if not words: return None
    legal = re.sub(r"\W+", " ", c["name"].lower()).strip()
    for host in dict.fromkeys(["-".join(words) + ".de", "".join(words) + ".de", words[0] + ".de", "".join(words) + ".com"]):
        if len(host) < 7 or len(host) > 50: continue
        for path in ("", "/impressum"):
            p = http.page(f"https://www.{host}{path}")
            if p and legal in re.sub(r"\W+", " ", enrich.text_links(p[1])[0].lower()): return usable(p[0])
            if not p and not path: break

def search_web(c, city, log):
    k = os.environ.get("FIRECRAWL_API_KEY")
    if not k or len(_warned) > 2: return None
    with _lock:                                   # the free plan allows only a few searches a minute
        time.sleep(max(0, 6.5 - (time.monotonic() - _last[0]))); _last[0] = time.monotonic()
        try:
            r = http.request("POST", "https://api.firecrawl.dev/v2/search", tries=1, timeout=40, headers={"Authorization": f"Bearer {k}"},
                             json={"query": f"{c['name']} {city} Impressum", "limit": 5})
        except Exception as e: log(f"  Firecrawl search failed ({type(e).__name__})"); return None
        if r.status_code != 200:
            _warned.append(1); log({401: "  Firecrawl rejected the key: check it was pasted in full", 402: "  Firecrawl: no credits left"}.get(r.status_code, f"  Firecrawl answered {r.status_code}"))
            return None
    for hit in (r.json().get("data") or {}).get("web") or []:
        u = usable(hit.get("url"), c["name"])
        if u: return u

def website(c, detail, osm, city, log):
    """Cheapest source first. A link or search hit must share a word with the company name."""
    for url, how, n in (((osm.get(c["key"]) or {}).get("website"), "OpenStreetMap", None), (detail.get("allianzpartnerUrl"), "job ad link", c["name"])):
        u = usable(url, n)
        if u: return u, how
    if not c["ads"]: return None, None
    u = guess(c)
    if u: return u, "address matched to company name"
    u = search_web(c, city, log)
    return (u, "web search") if u else (None, None)
