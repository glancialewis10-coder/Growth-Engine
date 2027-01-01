import "server-only"; import { calculate, euro, type Inputs } from "./lunch"; import { COPY, type Lang } from "./copy";
/** Sends only what the person asked for. Without a mail key nothing leaves the system. */
export async function sendResult(o: { to: string; name: string; inputs: Inputs; lang: Lang; pdf: string; confirmToken: string | null }): Promise<boolean> {
  const { RESEND_API_KEY: key, MAIL_FROM: from, SITE_URL: site } = process.env; if (!key || !from || !site) return false;
  const de = o.lang === "de", m = euro(calculate(o.inputs).monthly, o.lang, 0), link = o.confirmToken && `${site}/bestaetigen?token=${o.confirmToken}&lang=${o.lang}`;
  const text = de
    ? `Guten Tag ${o.name},\n\nIhre Berechnung hängt als PDF an. Mit Ihren Zahlen kostet der Zuschuss zum Mittagessen etwa ${m} im Monat.\n${link ? `\nSie haben angekreuzt, dass Sie weitere E-Mails möchten. Bitte bestätigen Sie das hier:\n${link}\nOhne Bestätigung schreiben wir Ihnen nicht weiter.\n` : ""}\n${COPY.de.notice}`
    : `Hello ${o.name},\n\nYour calculation is attached as a PDF. With your numbers, the lunch subsidy costs about ${m} a month.\n${link ? `\nYou ticked that you would like further emails. Please confirm here:\n${link}\nWithout confirmation we will not write again.\n` : ""}\n${COPY.en.notice}`;
  try {
    const res = await fetch("https://api.resend.com/emails", { method: "POST", signal: AbortSignal.timeout(10000), headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: JSON.stringify({ from, to: [o.to], subject: de ? "Ihre Mittagessen-Berechnung" : "Your lunch calculation", text, attachments: [{ filename: de ? "mittagessen-rechnung.pdf" : "lunch-calculation.pdf", content: o.pdf }] }) });
    if (!res.ok) console.error("mail refused", res.status, (await res.text()).slice(0, 200)); return res.ok;
  } catch { console.error("mail service not reachable"); return false; }
}
