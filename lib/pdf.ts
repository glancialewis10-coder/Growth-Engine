import { PDFDocument, rgb, StandardFonts } from "pdf-lib"; import { calculate, euro, type Inputs } from "./lunch.ts"; import { COPY, type Lang } from "./copy.ts";
export async function resultPdf(company: string, i: Inputs, lang: Lang) {
  const t = COPY[lang], r = calculate(i), doc = await PDFDocument.create(), page = doc.addPage([595, 842]);
  const f = await doc.embedFont(StandardFonts.Helvetica), b = await doc.embedFont(StandardFonts.HelveticaBold), chars = new Set(f.getCharacterSet());
  const safe = (s: string) => [...s.replace(/[\u00a0\u202f]/g, " ")].map((c) => (chars.has(c.codePointAt(0)!) ? c : "?")).join("");
  const ink = rgb(0.21, 0.06, 0.16), beet = rgb(0.49, 0.09, 0.28); let y = 770;
  const line = (s: string, size = 11, font = f, color = ink, gap = 1.5) => { let row = ""; const out: string[] = []; for (const w of safe(s).split(" ")) { if (font.widthOfTextAtSize(`${row} ${w}`, size) > 483 && row) { out.push(row); row = w; } else row = row ? `${row} ${w}` : w; } out.push(row); for (const o of out) { page.drawText(o, { x: 56, y, size, font, color }); y -= size * gap; } };
  line(t.notice, 9); y -= 26; line(company, 13); y -= 16; line(t.h1, 26, b); y -= 16;
  const w = 483 * (r.share / i.price); page.drawRectangle({ x: 56, y: y - 62, width: 483, height: 72, color: rgb(0.81, 0.89, 0.61) }); page.drawRectangle({ x: 56, y: y - 62, width: w, height: 72, color: rgb(0.96, 0.74, 0.17) });
  y -= 92; line(`${t.firm}: ${euro(r.share, lang)}     ${t.staff}: ${euro(r.employee, lang)}`, 12, b); line(t[r.taxCase]); y -= 44;
  line(euro(r.monthly, lang, 0), 40, b, beet, 0.7); line(t.month, 12); y -= 18;
  const rows: [string, string][] = [[t.headcount, String(i.staff)], [t.days, String(i.daysPerWeek)], [t.uptake, `${i.uptake} %`], [t.price, euro(i.price, lang)], [t.meals, r.meals.toLocaleString(lang)], [t.person, euro(r.perPerson, lang)], [t.year, euro(r.yearly, lang, 0)], ...(r.tax ? [[t.tax, euro(r.tax, lang, 0)] as [string, string]] : []), [t.raise, euro(r.raise, lang, 0)]];
  for (const [k, v] of rows) { page.drawText(safe(k), { x: 56, y, size: 11, font: f, color: ink }); page.drawText(safe(v), { x: 539 - b.widthOfTextAtSize(safe(v), 11), y, size: 11, font: b, color: ink }); page.drawLine({ start: { x: 56, y: y - 8 }, end: { x: 539, y: y - 8 }, thickness: 0.5, color: rgb(0.79, 0.73, 0.77) }); y -= 25; }
  y -= 14; line(t.fine, 9); return Buffer.from(await doc.save()).toString("base64");
}
