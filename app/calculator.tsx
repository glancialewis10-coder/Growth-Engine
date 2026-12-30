"use client";
import { useState } from "react";
import { calculate, DEFAULTS, euro, type Inputs } from "@/lib/lunch";
import { CONSENT, COPY, type Lang } from "@/lib/copy";

export default function Calculator() {
  const [lang, setLang] = useState<Lang>("de"), [i, setI] = useState<Inputs>(DEFAULTS);
  const [state, setState] = useState<"idle" | "sending" | "error">("idle"), [done, setDone] = useState<{ sent: boolean; consent: boolean; pdf: string } | null>(null);
  const t = COPY[lang], r = calculate(i), e = (n: number, d = 2) => euro(n, lang, d);
  const set = (k: keyof Inputs, v: number) => setI((p) => { const n = { ...p, [k]: v }; return { ...n, share: Math.min(n.share, n.price) }; });
  const pct = (r.share / i.price) * 100;
  const slider = (k: keyof Inputs, label: string, min: number, max: number, step: number, show: string) => (
    <div className="field"><label htmlFor={k}>{label}<output htmlFor={k}>{show}</output></label><input id={k} type="range" min={min} max={max} step={step} value={i[k]} onChange={(ev) => set(k, +ev.target.value)} /></div>);

  async function send(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault(); const f = new FormData(ev.currentTarget); setState("sending");
    try {
      const res = await fetch("/api/lead", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...Object.fromEntries(f), consent: f.has("consent"), lang, inputs: i }) });
      if (!res.ok) throw new Error(); setDone(await res.json()); setState("idle");
    } catch { setState("error"); }
  }
  return (
    <div lang={lang}>
      <div className="notice"><div className="wrap"><span>{t.notice}</span><button onClick={() => { const n = lang === "de" ? "en" : "de"; setLang(n); document.documentElement.lang = n; }}>{t.other}</button></div></div>
      <main>
        <section className="wrap hero">
          <h1>{t.h1}</h1><p>{t.intro}</p>
          <div className="split">
            <div className="firm" style={{ width: `${pct}%` }}>{pct > 22 && <>{t.firm}<span className="num">{e(r.share)}</span></>}</div>
            <div className="staff">{pct < 78 && <>{t.staff}<span className="num">{e(r.employee)}</span></>}</div>
            <i style={{ left: `${pct}%` }} />
            <input type="range" aria-label={t.slider} aria-valuetext={e(r.share)} min={0} max={i.price} step={0.1} value={r.share} onChange={(ev) => set("share", +ev.target.value)} />
          </div>
          <div className="verdict" aria-live="polite"><strong>{t[r.taxCase]}</strong>{r.share !== r.recommendedShare && <button onClick={() => set("share", r.recommendedShare)}>{t.best} ({e(r.recommendedShare)})</button>}</div>
        </section>
        <section className="calc"><div className="wrap">
          <div>
            {slider("staff", t.headcount, 10, 1000, 5, String(i.staff))}{slider("daysPerWeek", t.days, 1, 5, 1, String(i.daysPerWeek))}
            {slider("uptake", t.uptake, 10, 100, 5, `${i.uptake} %`)}{slider("price", t.price, 7.9, 10.4, 0.1, e(i.price))}
          </div>
          <div className="total"><span className="num">{e(r.monthly, 0)}</span><p>{t.month}</p>
            <dl><div><dt>{t.meals}</dt><dd>{r.meals.toLocaleString(lang)}</dd></div><div><dt>{t.person}</dt><dd>{e(r.perPerson)}</dd></div><div><dt>{t.year}</dt><dd>{e(r.yearly, 0)}</dd></div>
              {r.tax > 0 && <div><dt>{t.tax}</dt><dd>{e(r.tax, 0)}</dd></div>}<div><dt>{t.raise}</dt><dd>{e(r.raise, 0)}</dd></div></dl></div>
          <p className="fine" style={{ gridColumn: "1/-1", margin: 0 }}>{t.fine}</p>
        </div></section>
        <section className="ask"><div className="wrap">
          <div><h2>{t.askH}</h2><p>{t.askP}</p></div>
          {done ? <div role="status"><h2>{t.doneH}</h2><p>{done.sent ? t.sent : t.notSent} {done.sent && done.consent && t.confirm}</p><p><a download={lang === "de" ? "mittagessen-rechnung.pdf" : "lunch-calculation.pdf"} href={`data:application/pdf;base64,${done.pdf}`}>{t.download}</a></p></div> :
            <form onSubmit={send}>
              <div className="two"><label>{t.name}<input name="name" required maxLength={100} autoComplete="name" /></label><label>{t.company}<input name="company" required maxLength={150} autoComplete="organization" /></label></div>
              <label>{t.email}<input name="email" type="email" required maxLength={200} autoComplete="email" /></label>
              <div className="two"><label>{t.headcount}<input key={i.staff} name="headcount" type="number" min={1} max={20000} required defaultValue={i.staff} /></label><label>{t.postcode}<input name="postcode" inputMode="numeric" pattern="\d{5}" required maxLength={5} autoComplete="postal-code" /></label></div>
              <input className="hp" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" />
              <label className="check"><input type="checkbox" name="consent" /><span>{t.optional} {CONSENT[lang]}</span></label>
              {state === "error" && <p className="err" role="alert">{t.error}</p>}
              <button className="go" disabled={state === "sending"}>{state === "sending" ? t.going : t.go}</button>
            </form>}
        </div></section>
      </main>
      <footer><div className="wrap"><a href="/privacy">{t.privacy}</a></div></footer>
    </div>);
}
