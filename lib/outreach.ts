import { calculate, DEFAULTS, euro } from "./lunch.ts"; import type { Company } from "./crm.ts";
/** Who we write to. Add a persona here and it appears in the CRM; nothing else changes. */
export const PERSONAS = {
  hr: { label: "HR", match: /personal|people|human|\bhr\b|kultur|culture|recruit/i,
    de: "Ein gemeinsames Mittagessen ist ein Benefit, den Ihr Team an jedem Bürotag merkt.", en: "Lunch together is a benefit your team notices on every office day." },
  office: { label: "Office manager", match: /office|assisten|verwaltung|empfang/i,
    de: "Sie müssten dafür nichts einsammeln, abrechnen oder nachbestellen.", en: "You would not have to collect money, settle bills or reorder anything." },
  workplace: { label: "Workplace or facility", match: /facility|workplace|gebäude|standort/i,
    de: "Dafür braucht es keine eigene Küche und keinen Umbau.", en: "It needs no kitchen of your own and no building work." },
  finance: { label: "Finance", match: /cfo|finan|controlling|kaufm/i,
    de: "Sie legen den Zuschuss pro Essen fest und kennen die Kosten vorher. Bis 7,80 € pro Arbeitstag ist er 2027 steuerlich begünstigt.", en: "You set the subsidy per meal and know the cost in advance. Up to €7.80 per working day has a tax advantage in 2027." },
  md: { label: "Managing director", match: /geschäftsf|managing|vorstand|ceo|inhaber|director/i,
    de: "Ein gutes Mittagessen ist ein Grund, ins Büro zu kommen, und spricht im Bewerbungsgespräch für Sie.", en: "Good lunch is a reason to come to the office, and it speaks for you in job interviews." },
  procurement: { label: "Procurement", match: /einkauf|procure|purchas/i,
    de: "Sie hätten einen Ansprechpartner und feste Preise pro Gericht.", en: "You would have one point of contact and fixed prices per dish." },
} as const;
export type Persona = keyof typeof PERSONAS; type Two = { de: string; en: string }; export type Hook = { topic: Two; hook: Two; idea: Two; question: Two };
export type Draft = { step: string; day: number; channel: "Letter" | "LinkedIn" | "Phone" | "Email"; subject: string | null; body_de: string; body_en: string; facts_used: { fact: string; source: string | null }[]; legal_basis: string };
export const personaFor = (c: Company): Persona => (Object.keys(PERSONAS) as Persona[]).find((p) => PERSONAS[p].match.test(c.facts.contact?.role ?? "")) ?? "md";

/** Hand-checked hook if there is one, otherwise built from the strongest signal. */
export function hookFor(c: Company): Hook {
  const own = (c.facts as { outreach?: Hook }).outreach; if (own?.topic && own.hook && own.idea && own.question) return own;
  const f = c.facts, n = f.openings ?? 0, question = { de: "Wie löst Ihr Team heute das Mittagessen?", en: "How does your team sort out lunch today?" };
  const tasting = { de: "Mein Vorschlag: ein Probeessen für ein Team, danach entscheiden Sie.", en: "My suggestion: a tasting for one team, then you decide." };
  if (f.move?.value) return { topic: { de: "Ihr neuer Standort", en: "Your new location" }, hook: { de: "ich habe gelesen, dass sich Ihr Standort verändert. Dann stellt sich auch die Frage nach dem Mittagessen neu.", en: "I read that your location is changing. That also reopens the question of lunch." }, idea: tasting, question };
  if (c.signals.includes("Growing headcount") && n > 1) return { topic: { de: `Ihre ${n} offenen Stellen`, en: `Your ${n} open positions` }, hook: { de: `Sie suchen gerade für ${n} Stellen Verstärkung. Neue Leute kommen leichter an, wenn alle zusammen essen.`, en: `You are hiring for ${n} positions. New people settle in faster when everyone eats together.` }, idea: tasting, question };
  if (c.signals.includes("Office/HR job ad")) return { topic: { de: "Ihre Stelle im Büro- und Personalbereich", en: "Your office and HR opening" }, hook: { de: "Sie verstärken gerade Büro oder Personal. Oft kommen dann auch die Benefits auf den Tisch.", en: "You are strengthening your office or HR team. Benefits often come up at the same time." }, idea: tasting, question };
  if (f.food) return { topic: { de: "Ihre Benefits fürs Team", en: "Your team benefits" }, hook: { de: "auf Ihrer Karriereseite steht, dass Sie Ihr Team schon mit Essen oder Getränken versorgen. Mittagessen wäre der nächste Schritt.", en: "your careers page says you already provide food or drinks. Lunch would be the next step." }, idea: tasting, question };
  return { topic: { de: "Mittagessen für Ihr Team", en: "Lunch for your team" }, hook: { de: `wir starten in ${c.city} und sprechen mit Firmen, deren Teams viel vor Ort sind.`, en: `we are starting in ${c.city} and talking to companies whose teams are often on site.` }, idea: tasting, question };
}
const up = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export function sequence(c: Company, persona: Persona = personaFor(c)): Draft[] {
  const who = c.facts.contact?.name; if (!who) throw new Error("No named contact yet"); if (c.do_not_contact) throw new Error("Marked do not contact");
  const h = hookFor(c), p = PERSONAS[persona], staff = c.facts.staff?.on_site || DEFAULTS.staff, est = !c.facts.staff?.on_site, r = calculate({ ...DEFAULTS, staff }), hi = { de: `Guten Tag ${who},`, en: `Hello ${who},` };
  const m = { de: euro(r.monthly, "de", 0), en: euro(r.monthly, "en", 0) }, low = calculate({ ...DEFAULTS, staff, daysPerWeek: 1 }).monthly, each = { de: euro(r.perPerson, "de", 0), en: euro(r.perPerson, "en", 0) }, one = { de: euro(Math.round(low / 10) * 10, "de", 0), en: euro(Math.round(low / 10) * 10, "en", 0) }, sign = "[Name]\nBella&Bona"; let host = ""; try { host = new URL(c.facts.contact?.source ?? "").hostname.replace(/^www\./, ""); } catch { /* no source link */ }
  const from = { de: `Ihren Namen haben wir aus einer öffentlichen Quelle${host ? ` (${host})` : ""}. Wenn Sie nichts mehr von uns hören möchten, genügt eine kurze Nachricht.`, en: `We found your name in a public source${host ? ` (${host})` : ""}. If you would rather not hear from us, a short message is enough.` };
  const stop = { de: "Sie möchten keine E-Mails mehr von uns? Dann antworten Sie einfach kurz.", en: "Don't want any more emails from us? Just send a short reply." };
  const facts = [{ fact: c.signals.join(", ") || "No signal", source: c.facts.move?.source ?? c.facts.food?.source ?? c.facts.staff?.source ?? null }, { fact: est ? "Staff on site unknown, example with 80 used" : `About ${staff} staff on site`, source: c.facts.staff?.source ?? null }, { fact: `${who}, ${c.facts.contact?.role ?? "role unknown"}`, source: c.facts.contact?.source ?? null }];
  const L = { letter: "Post is allowed. The letter says where the name comes from and how to object.", li: "A plain request to connect, with no offer in it.", li2: "Only after they accept. A question, no offer.", li3: "Only if they answered and showed interest.", call: "A person calls, not a machine. Needs a likely interest: the signal above.", mail: "Locked until they agree to emails. The phone call asks for this." };
  const d = (step: string, day: number, channel: Draft["channel"], subject: Two | null, de: string, en: string, legal_basis: string): Draft => ({ step, day, channel, subject: subject && `${subject.de} | ${subject.en}`, body_de: de, body_en: en, facts_used: facts, legal_basis });
  const base = { de: est ? "als Beispiel 80 Personen vor Ort" : `etwa ${staff} Personen vor Ort`, en: est ? "80 people on site as an example" : `about ${staff} people on site` };
  return [
    d("1. Letter", 0, "Letter", h.topic, `${hi.de}\n\n${h.hook.de}\n\n${p.de} ${h.idea.de}\n\nUnsere Gerichte kosten zwischen 7,90 und 10,40 €. Welchen Teil die Firma übernimmt, entscheiden Sie. Wir bereiten gerade unseren Start in ${c.city} vor. Ich rufe Sie in den nächsten Tagen kurz an.\n\n${sign}\n\n${from.de}`,
      `${hi.en}\n\n${up(h.hook.en)}\n\n${p.en} ${h.idea.en}\n\nOur dishes cost between €7.90 and €10.40. You decide how much the company covers. We are preparing our start in ${c.city}. I will call you briefly in the next few days.\n\n${sign}\n\n${from.en}`, L.letter),
    d("2. LinkedIn request", 3, "LinkedIn", null, `Guten Tag ${who}, mir ist aufgefallen: ${h.topic.de}. Ich arbeite für Bella&Bona in ${c.city} und würde mich gern vernetzen.`, `Hello ${who}, I noticed: ${h.topic.en}. I work for Bella&Bona in ${c.city} and would like to connect.`, L.li),
    d("3. Phone call", 5, "Phone", null, `Guten Tag, hier ist [Name] von Bella&Bona. Ich hatte Ihnen geschrieben. Haben Sie zwei Minuten?\n\n${h.question.de}\n\nBei „Wir haben schon eine Kantine“: Das ist gut. Wird sie von allen genutzt, auch an ruhigen Tagen?\nBei „Zu teuer“: Bei Ihrer Größe wären es etwa ${m.de} im Monat, wenn 60 % an drei Tagen mitessen. Den Zuschuss legen Sie fest.\n\nZum Schluss: Möchten Sie ein Probeessen für ein Team? Und darf ich Ihnen die Rechnung per E-Mail schicken und mich dort wieder melden?`,
      `Hello, this is [Name] from Bella&Bona. I wrote to you. Do you have two minutes?\n\n${h.question.en}\n\nIf “we already have a canteen”: That is good. Does everyone use it, even on quiet days?\nIf “too expensive”: At your size it would be about ${m.en} a month if 60% join on three days. You set the subsidy.\n\nTo close: Would you like a tasting for one team? And may I email you the calculation and stay in touch that way?`, L.call),
    d("4. First email", 6, "Email", h.topic, `${hi.de}\n\ndanke für das Gespräch. Kurz zusammengefasst: ${h.hook.de}\n\n${h.idea.de}\n\nPasst Ihnen dafür ein Termin in den nächsten zwei Wochen?\n\n${sign}\n\n${stop.de}`, `${hi.en}\n\nThank you for the call. In short: ${h.hook.en}\n\n${h.idea.en}\n\nWould a date in the next two weeks suit you?\n\n${sign}\n\n${stop.en}`, L.mail),
    d("5. LinkedIn message", 8, "LinkedIn", null, `Danke fürs Vernetzen, ${who}. Eine Frage aus Neugier: ${h.question.de}`, `Thank you for connecting, ${who}. One question out of curiosity: ${h.question.en}`, L.li2),
    d("6. Second email", 11, "Email", { de: `Etwa ${m.de} im Monat für Mittagessen`, en: `About ${m.en} a month for lunch` },
      `${hi.de}\n\neine Firma kann einen Teil des Mittagessens als Benefit für ihr Team übernehmen. Ich habe grob ausgerechnet, was das bei Ihnen kosten könnte.\n\nIch rechne mit ${base.de}. Wenn 60 % davon mitessen, sind das ungefähr ${r.eaters} Personen, an drei Tagen pro Woche.\n\nFür jede dieser Personen zahlt die Firma etwa ${each.de} im Monat, zusammen also rund ${m.de}. Bei einem Essen für 9,50 € sind das 4,80 € von der Firma und 4,70 € von der Person selbst. Bei dieser Aufteilung fällt auf den Zuschuss keine Lohnsteuer an.\n\nSie können auch kleiner anfangen: Mit einem Essenstag pro Woche wären es rund ${one.de} im Monat.\n\nPassen diese Annahmen zu Ihnen? Wenn nicht, schicken Sie mir gern Ihre Zahlen, dann rechne ich neu.\n\n${sign}\n\n${stop.de}`,
      `${hi.en}\n\nA company can pay part of lunch as a benefit for its team. I made a rough estimate of what that could cost you.\n\nI assume ${base.en}. If 60% of them join, that is roughly ${r.eaters} people, three days a week.\n\nFor each of them, the company pays about ${each.en} a month, so roughly ${m.en} in total. For a €9.50 meal, that means €4.80 from the company and €4.70 from the employee. With this split, there is no wage tax on the subsidy.\n\nYou can also start smaller: one lunch day a week would be roughly ${one.en} a month.\n\nDo these assumptions fit? If not, send me your numbers and I will work it out again.\n\n${sign}\n\n${stop.en}`, L.mail),
    d("7. LinkedIn offer", 15, "LinkedIn", null, `Danke für Ihre Antwort, ${who}. ${h.idea.de} Soll ich Ihnen zwei Termine vorschlagen?`, `Thank you for your answer, ${who}. ${h.idea.en} Shall I suggest two dates?`, L.li3),
    d("8. Last email", 18, "Email", { de: "Soll ich das Thema schließen?", en: "Shall I close this?" }, `${hi.de}\n\nich möchte Ihr Postfach nicht füllen. Ist Mittagessen gerade kein Thema, schreibe ich nicht weiter.\n\nFalls doch: ${up(h.idea.de.replace(/^Mein Vorschlag: /, ""))} Ein kurzes „Ja“ reicht.\n\n${sign}\n\n${stop.de}`, `${hi.en}\n\nI do not want to fill your inbox. If lunch is not a topic right now, I will stop writing.\n\nIf it is: ${up(h.idea.en.replace(/^My suggestion: /, ""))} A short “yes” is enough.\n\n${sign}\n\n${stop.en}`, L.mail),
  ];
}
/** Runs before a person sees a draft, and again when they edit it. */
export function check(m: { channel: string; step: string; body_de: string; body_en: string | null }): string[] {
  const bad: string[] = [], all = `${m.body_de}\n${m.body_en ?? ""}`;
  if (m.step.startsWith("2.") && Math.max(m.body_de.length, (m.body_en ?? "").length) > 200) bad.push("Longer than 200 characters, LinkedIn may cut it");
  if (/undefined|null|NaN|\{|\}/.test(all)) bad.push("A value is missing");
  if (/garantier|guarante|nummer 1|number one|kunden wie|customers like|testsieger|kostenlos für|studie zeigt|studies show/i.test(all)) bad.push("Contains a claim we cannot prove");
  if (m.channel === "Email" && !/keine E-Mails mehr/.test(m.body_de)) bad.push("The way to stop emails is missing");
  if (m.step.startsWith("1.") && !/öffentlichen Quelle/.test(m.body_de)) bad.push("The source of the name is missing");
  return bad;
}
/** Best companies that can really be written to: right size, a signal and a named person. */
export const topTen = (all: Company[]) => all.filter((c) => c.list === "target" && c.signals.length && c.facts.contact?.name && !c.do_not_contact).sort((a, b) => b.score - a.score).slice(0, 10);
