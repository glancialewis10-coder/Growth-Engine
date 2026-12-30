"""One polite HTTP client: identifies itself, obeys robots.txt, retries briefly."""
import time, urllib.robotparser
from urllib.parse import urlparse
import requests

UA = "BellaBonaCaseStudyBot/1.0 (case study; low volume)"
_robots = {}

def request(method, url, tries=3, **kw):
    kw.setdefault("timeout", 20)
    for i in range(tries):
        try:
            r = requests.request(method, url, **kw)
            if r.status_code in (429, 500, 502, 503, 504) and i < tries - 1:
                time.sleep(2 ** i); continue
            return r
        except requests.RequestException:
            if i == tries - 1: raise
            time.sleep(2 ** i)

def allowed(url):
    p = urlparse(url); root = f"{p.scheme}://{p.netloc}"
    if root not in _robots:
        rp = urllib.robotparser.RobotFileParser()
        try:
            r = request("GET", root + "/robots.txt", tries=1, headers={"User-Agent": UA}, timeout=8)
            rp.parse(r.text.splitlines() if r.status_code == 200 else [])
        except requests.RequestException:
            rp.parse([])
        _robots[root] = rp
    return _robots[root].can_fetch(UA, url)

def page(url):
    """HTML of a public page, or None. Never raises."""
    try:
        if not allowed(url): return None
        r = request("GET", url, tries=2, headers={"User-Agent": UA, "Accept-Language": "de"}, timeout=12)
        time.sleep(0.4)
        if r.status_code == 200 and "html" in r.headers.get("content-type", ""):
            r.encoding = r.apparent_encoding if "charset" not in r.headers.get("content-type", "") else r.encoding
            return r.url, r.text
    except requests.RequestException:
        pass
    return None
