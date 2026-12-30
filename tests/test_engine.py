"""Runs the whole engine against invented companies. No network."""
import base64, csv, json, sys
from datetime import date
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parents[1]))
from lead_engine import http, run

ad = lambda ref, who, title, d, url=None: {"refnr": ref, "arbeitgeber": who, "titel": title, "aktuelleVeroeffentlichungsdatum": d, "externeUrl": url, "arbeitsort": {"ort": "Teststadt", "plz": 99999, "koordinaten": {"lat": 49.4, "lon": 11.0}}}
ADS = [ad("A1", "Muster Software GmbH", "Office Manager (m/w/d)", "2026-12-20", "https://www.muster-software.test/job"),
       *[ad(f"A{i}", "Muster Software GmbH", "Softwareentwickler", "2026-12-10") for i in range(2, 7)],
       ad("B1", "Beispiel Maschinenbau AG", "Personalreferent", "2026-10-20", "https://beispiel.test/x"),
       ad("C1", "Klein & Fein GmbH", "Empfang", "2026-12-28", "https://klein.test"),
       ad("D1", "Fixe Personalservice GmbH", "Empfang", "2026-12-28"), ad("E1", "Rätsel Consulting GmbH", "Controller", "2026-12-28")]
DETAIL = {"A1": {"stellenangebotsBeschreibung": "Ihre Ansprechpartnerin:\nFrau Erika Probe\nObstkorb", "branche": "Softwareentwicklung"}}
SITE = {"https://www.muster-software.test": '<a href="/impressum">Impressum</a><a href="/news">News</a><script>999 Mitarbeiter</script><p>Seit 2012. 180 Mitarbeitende in Teststadt, 2.400 Mitarbeiter weltweit</p>',
        "https://www.muster-software.test/impressum": "Musterstraße 5<br>99999 Teststadt<br>Geschäftsführer: Max Vorlage", "https://www.muster-software.test/news": "Umzug: Unser neues Büro ist seit Oktober 2026 offen. Wir haben keine Kantine.",
        "https://beispiel.test": '<a href="/karriere">Karriere</a>Maschinenbau mit 1.200 Beschäftigten', "https://beispiel.test/karriere": "Benefits: Betriebskantine, Parkplatz",
        "https://klein.test": "Wir sind 15 Mitarbeiter"}

class R:
    def __init__(s, j): s.status_code, s._j = 200, j
    def json(s): return s._j
def fake(method, url, **kw):
    if "app/jobs" in url: return R({"stellenangebote": ADS if kw["params"]["was"] == "Office Manager" else []})
    if "jobdetails" in url: return R(DETAIL.get(base64.b64decode(url.split("/")[-1]).decode(), {}))
    if "overpass" in url: return R({"elements": []})
    raise AssertionError(url)

def test_run(tmp_path, monkeypatch):
    for k in ("SUPABASE_URL", "FIRECRAWL_API_KEY"): monkeypatch.delenv(k, raising=False)
    monkeypatch.setattr(http, "request", fake); monkeypatch.setattr(http, "page", lambda u: (u, SITE[u.rstrip("/")]) if u.rstrip("/") in SITE else None)
    assert run.main(["--city", "Teststadt", "--out", str(tmp_path)], date(2026, 12, 30)) == 0
    rows = json.loads((tmp_path / "teststadt.json").read_text()); by = {r["name"]: r for r in rows}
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
    assert len(list(csv.reader(open(tmp_path / "teststadt.csv", encoding="utf-8-sig")))) == 5
