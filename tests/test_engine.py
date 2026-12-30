"""Runs the whole engine against invented companies. No network."""
import base64, csv, json, sys
from datetime import date
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parents[1]))
from lead_engine import http, run

ad = lambda ref, who, title, d, url=None: {"referenznummer": ref, "firma": who, "stellenangebotsTitel": title, "datumErsteVeroeffentlichung": d, "allianzpartnerUrl": url,
    "stellenlokationen": [{"adresse": {"region": "BAYERN"}}, {"adresse": {"plz": "99999", "ort": "Teststadt"}}]}
ADS = [ad("A1", "Muster Software GmbH", "Office Manager (m/w/d)", "2026-12-20", "https://www.muster-software.test/job"),
       *[ad(f"A{i}", "Muster Software GmbH", "Softwareentwickler", "2026-12-10") for i in range(2, 7)],
       ad("B1", "Beispiel Maschinenbau AG", "Personalreferent", "2026-10-20", "https://beispiel.test/x"),
       ad("C1", "Klein & Fein GmbH", "Empfang", "2026-12-28", "https://klein.test"),
       ad("T1", "Leih Muster GmbH", "Empfang", "2026-12-28"), ad("D1", "Fixe Personalservice GmbH", "Empfang", "2026-12-28"), ad("E1", "Rätsel Consulting GmbH", "Controller", "2026-12-28")]
DETAIL = {"A1": {"stellenangebotsBeschreibung": "**Ihre Ansprechpartnerin:**\nFrau Erika Probe\nObstkorb"}, "T1": {"istArbeitnehmerUeberlassung": True}}
SITE = {"https://www.muster-software.test": '<a href="/impressum">Impressum</a><a href="/news">News</a><script>999 Mitarbeiter</script><p>Software seit 2012. 180 Mitarbeitende in Teststadt, 2.400 Mitarbeiter weltweit</p>',
        "https://www.muster-software.test/impressum": "Musterstraße 5<br>99999 Teststadt<br>Geschäftsführer: Max Vorlage", "https://www.muster-software.test/news": "Umzug: Unser neues Büro ist seit Oktober 2026 offen. Wir haben keine Kantine.",
        "https://beispiel.test": '<a href="/karriere">Karriere</a>Maschinenbau mit 1.200 Beschäftigten', "https://beispiel.test/karriere": "Benefits: Betriebskantine, Parkplatz",
        "https://karten.test": '<a href="/jobs">Jobs</a>120 Mitarbeiter in Teststadt', "https://karten.test/jobs": "<li>Office Manager (m/w/d)</li><li>Entwickler (w/m/d)</li>", "https://winzig.test": "Unser Team",
        "https://klein.test": "Wir sind 15 Mitarbeiter"}

class R:
    def __init__(s, j): s.status_code, s._j = 200, j
    def json(s): return s._j
ref = lambda url: base64.b64decode(url.split("/")[-1]).decode()
def fake(method, url, **kw):
    if "v6/jobs" in url: return R({"ergebnisliste": ADS if kw["params"]["was"] == "Office Manager" else []})
    if "jobdetails" in url: return R({**next((a for a in ADS if a["referenznummer"] == ref(url)), {}), **DETAIL.get(ref(url), {})})
    if "overpass" in url: return R({"elements": [{"tags": x} for x in (
        {"name": "Karten Technik GmbH", "office": "it", "website": "https://karten.test"}, {"name": "Winzig IT GmbH", "office": "it", "website": "https://winzig.test"},
        {"name": "Amt Teststadt", "office": "government", "website": "https://amt.test"})]})
    raise AssertionError(url)

def test_run(tmp_path, monkeypatch):
    for k in ("SUPABASE_URL", "FIRECRAWL_API_KEY"): monkeypatch.delenv(k, raising=False)
    monkeypatch.setattr(http, "request", fake); monkeypatch.setattr(http, "page", lambda u: (u, SITE[u.rstrip("/")]) if u.rstrip("/") in SITE else None)
    assert run.main(["--city", "Teststadt", "--out", str(tmp_path)], date(2026, 12, 30)) == 0
    rows = json.loads((tmp_path / "teststadt.json").read_text()); by = {r["name"]: r for r in rows}
    assert "Leih Muster GmbH" not in by                                # temp agencies removed
    assert "Fixe Personalservice GmbH" not in by                       # recruiters removed
    m = by["Muster Software GmbH"]
    assert rows[0] is m or rows[0]["name"] == m["name"]
    assert (m["staff"]["value"], m["staff"]["scope"]) == (180, "site")  # local beats worldwide
    assert m["canteen"]["value"] == "no" and m["contact"]["name"] == "Erika Probe" and m["address"]["value"] == "Musterstraße 5, 99999 Teststadt"
    assert m["score"] == 100 and len(m["signals"]) == 4                 # every part at its maximum
    b = by["Beispiel Maschinenbau AG"]; assert b["canteen"]["value"] == "yes" and b["list"] == "canteen alternative"
    assert next(l for l in b["score_lines"] if l["part"] == "Office or HR job ad")["points"] == 7   # old ad halves
    assert by["Klein & Fein GmbH"]["list"] == "too small"
    r = by["Rätsel Consulting GmbH"]; assert r["canteen"]["value"] == "unknown" and r["website"] is None and r["list"] == "check headcount"
    k = by["Karten Technik GmbH"]; assert k["found_by"] == "OpenStreetMap" and k["office_hr_ad"]["title"].startswith("Office Manager") and k["openings"] == 2 and k["list"] == "target"
    assert "Winzig IT GmbH" not in by and "Amt Teststadt" not in by
    assert len(list(csv.reader(open(tmp_path / "teststadt.csv", encoding="utf-8-sig")))) == 6

def test_stops_when_refused(tmp_path, monkeypatch, capsys):
    r = R({}); r.status_code = 403; calls = []
    monkeypatch.setattr(http, "request", lambda *a, **k: calls.append(1) or r)
    assert run.main(["--city", "X", "--out", str(tmp_path)]) == 1 and len(calls) == 1 and "STOPPED" in capsys.readouterr().out

def test_guess_needs_the_legal_name(monkeypatch):
    from lead_engine import find
    pages = {"https://www.probe-technik.de": "Ein anderer Betrieb", "https://www.probetechnik.de": "Willkommen", "https://www.probetechnik.de/impressum": "Probe Technik GmbH, Teststadt"}
    monkeypatch.setattr(http, "page", lambda u: (u, pages[u]) if u in pages else None)
    assert find.guess({"name": "Probe Technik GmbH", "key": "probe technik"}) == "https://www.probetechnik.de"
