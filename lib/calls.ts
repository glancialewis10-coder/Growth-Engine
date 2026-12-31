export const AGENT_ID = "agent_4501mb6fjefjfq4smpgvc9tr8h0r"; // not a secret: calls only start from our own website
export const OUTCOMES = ["tasting booked", "follow up later", "not interested", "do not contact"] as const;
export type Outcome = (typeof OUTCOMES)[number]; export type Turn = { who: "Mia" | "Prospect"; text: string };
export type Result = { outcome: Outcome; summary: string; next_step: string; interest_quote: string; canteen: "yes" | "no" | "unknown"; objections: string[]; email_consent: boolean };
const s = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
export function readResult(raw: unknown): Result | null {
  const o = (raw ?? {}) as Record<string, unknown>; if (!(OUTCOMES as readonly string[]).includes(String(o.outcome))) return null;
  const quote = s(o.interest_quote, 400);
  return { outcome: o.outcome as Outcome, summary: s(o.summary, 1500), next_step: s(o.next_step, 400), interest_quote: /^none\.?$/i.test(quote) ? "" : quote, canteen: o.canteen === "yes" || o.canteen === "no" ? o.canteen : "unknown", objections: Array.isArray(o.objections) ? o.objections.slice(0, 8).map((x) => s(x, 200)).filter(Boolean) : [], email_consent: o.email_consent === true || o.email_consent === "true" };
}
export function readTurns(raw: unknown): Turn[] { return Array.isArray(raw) ? raw.slice(0, 200).map((t) => ({ who: (t as Turn)?.who === "Mia" ? ("Mia" as const) : ("Prospect" as const), text: s((t as Turn)?.text, 1500) })).filter((t) => t.text) : []; }
/** A simulated call must never count as a real qualified lead, so the result says what the stage WOULD be. */
export const STAGE_IF_REAL: Record<Outcome, string> = { "tasting booked": "Tasting booked", "follow up later": "In conversation", "not interested": "Not now", "do not contact": "Not now, and never contact again" };
export const DUE: Record<Outcome, number | null> = { "tasting booked": 1, "follow up later": 7, "not interested": null, "do not contact": null };
