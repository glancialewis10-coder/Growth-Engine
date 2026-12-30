"""Read a company's own pages and pull facts. Every fact keeps its source link and wording."""
import re
from datetime import date
from html import unescape
from html.parser import HTMLParser
from urllib.parse import urljoin, urlparse
from . import http, find

WANT = (("impressum", 1), ("imprint", 1), ("karriere", 2), ("career", 2), ("jobs", 2), ("benefits", 2), ("ueber-uns", 3), ("über uns", 3), ("unternehmen", 3), ("about", 3), ("news", 4), ("aktuell", 4), ("presse", 4))
NAME = r"(?:(?:Dr|Prof|Dipl)\.?(?:-\w+\.?)?[ ]+)*[A-ZÄÖÜ][a-zäöüß]+(?:-[A-ZÄÖÜ][a-zäöüß]+)?[ ]+(?:(?:von|van|de)[ ]+)?[A-ZÄÖÜ][a-zäöüß]+(?:-[A-ZÄÖÜ][a-zäöüß]+)?"

class _Text(HTMLParser):
    def __init__(s): super().__init__(); s.out, s.links, s.skip, s.href = [], [], 0, None
    def handle_starttag(s, t, a):
        if t in ("script", "style", "noscript"): s.skip += 1
        if t == "a": s.href = dict(a).get("href"); s.links.append([s.href, ""])
        if t in ("p", "br", "li", "div", "h1", "h2", "h3", "h4", "td", "tr"): s.out.append("\n")
    def handle_endtag(s, t):
        if t in ("script", "style", "noscript") and s.skip: s.skip -= 1
        if t == "a": s.href = None
    def handle_data(s, d):
        if s.skip: return
        s.out.append(d)
        if s.href and s.links: s.links[-1][1] += d

def text_links(html):
    p = _Text(); p.feed(html)
    t = re.sub(r"[ \t\xa0]+", " ", unescape("".join(p.out))); return re.sub(r"\s*\n\s*", "\n", t), p.links

def pages(site):
    first = http.page(site)
    if not first: return []
    url, html = first; txt, links = text_links(html); got = [(url, txt)]
    ranked = {}
    for href, label in links:
        if not href or href.startswith(("#", "mailto:", "tel:", "javascript:")): continue
        u = urljoin(url, href).split("#")[0]
        if urlparse(u).netloc.replace("www.", "") != urlparse(url).netloc.replace("www.", ""): continue
        for w, rank in WANT:
            if w in (href + " " + label).lower(): ranked[u] = min(rank, ranked.get(u, 9)); break
    seen = {}
    for u, rank in sorted(ranked.items(), key=lambda x: (x[1], len(x[0]))):
        if seen.get(rank, 0) >= (2 if rank == 2 else 1): continue
        seen[rank] = seen.get(rank, 0) + 1
        p = http.page(u)
        if p: got.append((p[0], text_links(p[1])[0]))
    return got

def _quote(t, m, pad=70): return re.sub(r"\s+", " ", t[max(0, m.start() - pad):m.end() + pad]).strip()

def staff(docs, city):
    """Prefers a number stated for this city. A company-wide number is kept but labelled."""
    best = None
    for url, t in docs:
        m = re.search(rf"davon\s+(?:rund\s+|ca\.\s+|etwa\s+)?(\d{{2,4}})\s+(?:Mitarbeit\w+\s+)?(?:am\s+Standort|am\s+Stammsitz|in)\s+{re.escape(city)}", t, re.I)
        if m: return {"value": int(m[1]), "scope": "site", "source": url, "quote": _quote(t, m)}
    rx = re.compile(r"(?<![\d.,])(\d{1,3}(?:\.\d{3})+|\d{2,6})\s*\+?\s*(?:engagierte\w*\s+|motivierte\w*\s+)?(?:Mitarbeit(?:er|ende)|Beschäftigte|Kolleg(?:en|innen)|employees)", re.I)
    for url, t in docs:
        for m in rx.finditer(t):
            n = int(m.group(1).replace(".", ""))
            if n < 10 or 1900 <= n <= 2035 and "." not in m.group(1): continue
            q = _quote(t, m)
            left = re.split(r"[,;\n]|\. ", t[max(0, m.start() - 70):m.start()])[-1]; right = re.split(r"[,;\n]|\. ", t[m.end():m.end() + 70])[0]
            local = city.lower() in (left + right).lower()  # same clause only, so a worldwide figure is not credited to this office
            cand = (local, n, url, q)
            if best is None or cand[:2] > best[:2]: best = cand
    if best: return {"value": best[1], "scope": "site" if best[0] else "company-wide", "source": best[2], "quote": best[3]}

def canteen(docs):
    """Yes only when stated, no only when stated. Silence is unknown."""
    for url, t in docs:
        m = re.search(r"\b(?:keine|ohne)\s+(?:eigene\s+)?(?:Betriebs)?(?:kantine|restaurant)", t, re.I)
        if m: return {"value": "no", "source": url, "quote": _quote(t, m)}
    for url, t in docs:
        m = re.search(r"\b(?:Betriebs|Mitarbeiter|Werks|Firmen)?(?:kantine|casino)\b|\b(?:Betriebs|Mitarbeiter)restaurant\b|\bcanteen\b", t, re.I)
        if m: return {"value": "yes", "source": url, "quote": _quote(t, m)}
    return {"value": "unknown"}

def food(docs):
    for url, t in docs:
        m = re.search(r"Essens(?:zuschuss|zulage|geld|marken|gutschein)\w*|Verpflegungszuschuss|Obstkorb|frisches Obst|kostenlose Getränke|Lunch\w*", t, re.I)
        if m: return {"value": m.group(0), "source": url, "quote": _quote(t, m)}

def move(docs, year):
    for url, t in docs:
        for m in re.finditer(r"neue[rsn]?\s+(?:Standort|Büro\w*|Firmensitz|Firmenzentrale|Hauptsitz|Räum\w+)|Umzug|umgezogen|Neubau", t, re.I):
            q = _quote(t, m, 160)
            if re.search(rf"\b({year}|{year - 1}|{year + 1})\b", q): return {"value": m.group(0), "source": url, "quote": q}

def contact(docs, ads_text):
    """HR or office contact named in the company's own job ad first; managing director as fallback."""
    for url, t in ads_text:
        m = re.search(rf"(?:Ansprechpartner(?:in)?|Ihr(?:e)? Kontakt|Rückfragen|Fragen beantwortet)[^\n]{{0,60}}?\n?\s*(?:Ihnen\s+)?(?:gerne\s+)?(?:Frau|Herr)n?\s+({NAME})", t)
        if m: return {"name": m.group(1), "role": "Recruiting contact in job ad", "kind": "role", "source": url}
    for url, t in docs:
        m = re.search(rf"(?:Geschäftsführ(?:er|erin|ung|ende\w*)|Vorstand|Vertreten durch)[^\n:]{{0,50}}:?\s*\n?\s*(?:Herrn?|Frau)?\s*({NAME})", t)
        if m: return {"name": m.group(1), "role": "Managing director", "kind": "md", "source": url}

def address(docs, ads, mapped=None):
    if mapped and re.search(r"\b\d{5}\b", mapped): return {"value": mapped, "source": "OpenStreetMap"}  # the local office, not the head office
    for url, t in docs:
        m = re.search(r"([A-ZÄÖÜ][\w.\-äöüß ]{2,40}?(?:straße|str\.|weg|platz|allee|ring|gasse|damm|ufer)\s*\d+\s?[a-z]?)\s*[\n,]*\s*(?:D-)?(\d{5})\s+([A-ZÄÖÜ][\w\-äöüß]+)", t, re.I)
        if m: return {"value": f"{m[1].strip()}, {m[2]} {m[3]}", "source": url}
    if mapped: return {"value": mapped, "source": "OpenStreetMap"}
    a = (ads[0].get("arbeitsort") if ads else None) or {}
    if a.get("ort"): return {"value": " ".join(str(x) for x in (a.get("strasse"), a.get("plz"), a["ort"]) if x), "source": find.ad_link(ads[0]["refnr"])}

def industry(docs, ads_text, s):
    """Most frequent industry words on the home page; the job ad is used only when the site says nothing."""
    for url, t in docs[:1] + ads_text[:1]:
        hits = {n: sum(t[:4000].lower().count(w) for w in ws) for n, ws in s["industries"].items()}
        n = max(hits, key=hits.get)
        if hits[n]: return {"value": n, "source": url}

GENDER = r"\((?:[mwdfx]\s*[/|*]\s*){1,3}[mwdfx]\)|\(all genders\)|\(gn\)"

def careers(docs, titles):
    """Openings listed on the company's own site: how many, and the first office or HR role."""
    lines = {l.strip(): url for url, t in docs for l in t.split("\n") if 8 < len(l.strip()) < 140 and re.search(GENDER, l, re.I)}
    hr = next(((l, u) for l, u in lines.items() if any(w in l.lower() for w in titles)), None)
    return len(lines), hr
