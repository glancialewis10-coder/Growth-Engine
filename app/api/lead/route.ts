import { parseInputs, route } from "@/lib/lunch"; import { CONSENT, type Lang } from "@/lib/copy"; import { saveLead, setFollowUp } from "@/lib/store"; import { resultPdf } from "@/lib/pdf"; import { sendResult } from "@/lib/mail";
const clean = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);
export async function POST(req: Request) {
  const raw = await req.text(); if (raw.length > 5000) return Response.json({ error: "too large" }, { status: 413 });
  let b: Record<string, unknown>; try { b = JSON.parse(raw) ?? {}; } catch { return Response.json({ error: "invalid" }, { status: 400 }); }
  const lang: Lang = b.lang === "en" ? "en" : "de", name = clean(b.name, 100), company = clean(b.company, 150), email = clean(b.email, 200).toLowerCase(), postcode = clean(b.postcode, 5), headcount = Number(b.headcount);
  if (b.website || !name || !company || !/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]{2,}$/.test(email) || !/^\d{5}$/.test(postcode) || !Number.isInteger(headcount) || headcount < 1 || headcount > 20000) return Response.json({ error: "invalid" }, { status: 400 });
  const inputs = parseInputs(b.inputs), to = route(headcount, postcode), consent = b.consent === true;
  try {
    const lead = await saveLead({ name, company, email, headcount, postcode, answers: { ...inputs, lang }, consent_text: consent ? CONSENT[lang] : null, route: to.route }, { title: to.task, dueDays: to.dueDays });
    const pdf = await resultPdf(company, inputs, lang), sent = !!lead.id && await sendResult({ to: email, name, inputs, lang, pdf, confirmToken: consent ? lead.confirm_token : null });
    if (lead.id) await setFollowUp(lead.id, sent ? "sent" : "not sent"); return Response.json({ sent, consent: consent && !!lead.confirm_token, pdf });
  } catch (e) { console.error("lead failed", e instanceof Error ? e.message : "database error"); return Response.json({ error: "failed" }, { status: 500 }); }
}
