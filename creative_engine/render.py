"""Brief -> finished creative -> checks -> folder. Usage: python -m creative_engine.render [--only 3]"""
import argparse, csv, json, re, shutil, subprocess, tempfile
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright
from .briefs import B
HERE = Path(__file__).parent; ROOT = HERE.parent; OUT = ROOT / "output" / "creatives"
FORMAT = {"s": "static", "c": "carousel", "v": "video", "a": "audio"}
END = ("Lunch im Büro, bald auch in Nürnberg.", "Lunch at the office, soon in Nuremberg too.")
BANNED = [(r"kunden wie|customers like|unsere kunden sagen|our customers say|bewertung|review|sterne|\bstars\b|testsieger", "invented customers or reviews"),
          (r"garantier|guarantee|nummer 1|number one|bestes? essen|cheapest|günstigste", "claim without proof"), (r"studie|study shows|\d+ ?% (der|of) ", "statistic without a source")]
def briefs():
    for n, b in enumerate(B, 1):
        angle, persona, f, platform, art, theme, hook, body, cta, *rest = b
        foot, slides = (rest + [None, None])[:2]
        yield dict(id=n, angle=angle, persona=persona, format=FORMAT[f], platform=platform, art=art, theme=theme, hook=hook, body=body, cta=cta, foot=foot, slides=slides, batch=1,
                   name=f"{n:02d}-{re.sub(r'[^a-z0-9]+', '-', angle.lower()).strip('-')}-{re.sub(r'[^a-z0-9]+', '-', persona.lower()).strip('-')}")
def check(b):
    """Rules a creative must pass before a person even looks at it."""
    txt = " ".join([*b["hook"], *b["body"], *(" ".join(s) for s in b["slides"] or [])]); bad = [why for p, why in BANNED if re.search(p, txt, re.I)]
    if re.search(r"lohnsteuer|wage tax|netto|take-home|7,80", txt, re.I) and not b["foot"]: bad.append("tax or pay figure without small print")
    if len(b["hook"][0]) > 60: bad.append("hook longer than 60 characters")
    if b["format"] == "audio" and not 25 <= len(b["body"][0].split()) <= 75: bad.append("script does not fit 15 to 30 seconds")
    return bad
def main():
    a = argparse.ArgumentParser(); a.add_argument("--only", type=int); a = a.parse_args(); rows = []
    with sync_playwright() as p:
        br = p.chromium.launch()
        for b in briefs():
            if a.only and b["id"] != a.only: continue
            d = OUT / b["format"]; d.mkdir(parents=True, exist_ok=True); bad = check(b); files = []
            if b["format"] == "audio":
                f = d / f"{b['name']}-script.txt"; f.write_text(f"{b['hook'][0]}\n\n{b['body'][0]}\n\n--- English ---\n{b['hook'][1]}\n\n{b['body'][1]}\n"); files = [f]
                voice = HERE / "audio" / f"{b['name']}.mp3"   # recorded with an ElevenLabs voice, one file per script
                if voice.exists(): shutil.copy(voice, d / voice.name); files = [d / voice.name, f]
            else:
                v = b["format"] == "video"; H = 1920 if v else 1350; pg = br.new_page(viewport={"width": 1080, "height": H})
                with tempfile.TemporaryDirectory() as t:
                    h = Path(t) / "t.html"; h.write_text((HERE / "template.html").read_text().replace("BASE", (ROOT / "node_modules").as_uri() + "/").replace("HEIGHT", str(H))); pg.goto(h.as_uri())
                    esc = lambda s: re.sub(r"(?<=\d) (?=€|Uhr|%)", "\u00a0", s).replace("&", "&amp;")
                    data = dict(theme=b["theme"], art=b["art"], hook=esc(b["hook"][0]), body=esc(b["body"][0]), cta=b["cta"][0], foot=b["foot"] and b["foot"][0], slides=b["slides"] and [[esc(x) for x in s] for s in b["slides"]], end=END[0])
                    if v: pg.evaluate("document.body.className='v'")
                    pg.evaluate("d=>show(d,1,0)", data); pg.evaluate("document.fonts.ready.then(()=>1)")
                    if v:
                        N, FPS = 150, 15
                        for i in range(N):
                            r = pg.evaluate("([d,p])=>show(d,p)", [data, i / (N - 1)]); bad += r; pg.screenshot(path=f"{t}/{i:03d}.jpg", type="jpeg", quality=92)
                        f = d / f"{b['name']}.mp4"
                        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-framerate", str(FPS), "-i", f"{t}/%03d.jpg", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "20", "-r", "30", "-movflags", "+faststart", str(f)], check=True); files = [f]
                    else:
                        for s in range(len(b["slides"]) + 2 if b["slides"] else 1):
                            bad += [f"slide {s+1}: {x}" for x in pg.evaluate("([d,s])=>show(d,1,s)", [data, s])]; f = d / (b["name"] + (f"-{s+1}" if b["slides"] else "") + ".png"); pg.screenshot(path=str(f)); files.append(f)
                pg.close()
            bad = sorted(set(bad)); print(("OK    " if not bad else "CHECK ") + b["name"], b["format"], bad or "", flush=True)
            rows.append({**{k: b[k] for k in ("id", "batch", "angle", "persona", "format", "platform")}, "hook_de": b["hook"][0], "hook_en": b["hook"][1], "text_de": b["body"][0], "text_en": b["body"][1], "call_to_action": b["cta"][0], "checks": "; ".join(bad) or "passed", "files": " ".join(str(f.relative_to(OUT)) for f in files)})
        br.close()
    if not a.only:
        with open(OUT / "index.csv", "w", newline="", encoding="utf-8-sig") as f: w = csv.DictWriter(f, rows[0].keys()); w.writeheader(); w.writerows(rows)
        web = ROOT / "public" / "creatives"; web.mkdir(parents=True, exist_ok=True)   # small copies for the CRM
        for r in rows:
            r["web"] = []
            for x in r["files"].split():
                src = OUT / x
                if src.suffix == ".png": Image.open(src).convert("RGB").resize((720, 900)).save(web / (src.stem + ".webp"), quality=84); r["web"].append(src.stem + ".webp")
                else: shutil.copy(src, web / src.name); r["web"].append(src.name)
        (HERE / "index.json").write_text(json.dumps(rows, ensure_ascii=False, indent=1))
if __name__ == "__main__": main()
