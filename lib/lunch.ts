/** German lunch benefit rules for 2027. One place, so a new year means changing two numbers. */
export const RULES = { year: 2027, mealValue: 4.7, taxFreeExtra: 3.1, flatTax: 0.25 };
export const MAX_SHARE = Math.round((RULES.mealValue + RULES.taxFreeExtra) * 100) / 100;
export type Inputs = { staff: number; daysPerWeek: number; uptake: number; price: number; share: number; employeeDeductions: number; employerExtra: number };
export const DEFAULTS: Inputs = { staff: 80, daysPerWeek: 3, uptake: 60, price: 9.5, share: 4.8, employeeDeductions: 45, employerExtra: 21 };
export type TaxCase = "none" | "flat" | "over";
const cents = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function calculate(i: Inputs) {
  const share = Math.min(i.share, i.price), employee = cents(i.price - share);
  const meals = Math.round(i.staff * (i.uptake / 100) * i.daysPerWeek * (52 / 12));
  const taxCase: TaxCase = share > MAX_SHARE ? "over" : employee >= RULES.mealValue ? "none" : "flat";
  // employee pays less than the official meal value: the gap is a benefit the employer can tax at a flat 25% (before solidarity and church tax)
  const taxPerMeal = taxCase === "flat" ? cents((RULES.mealValue - employee) * RULES.flatTax * 100) / 100 : 0;
  const benefit = cents(meals * share), tax = cents(meals * taxPerMeal), monthly = cents(benefit + tax);
  const eaters = Math.round(i.staff * (i.uptake / 100));
  const raise = cents((benefit / (1 - i.employeeDeductions / 100)) * (1 + i.employerExtra / 100));
  return { share, employee, meals, eaters, taxCase, benefit, tax, monthly, yearly: cents(monthly * 12), perPerson: eaters ? cents(monthly / eaters) : 0, raise, recommendedShare: cents(Math.min(MAX_SHARE, Math.max(0, i.price - RULES.mealValue))) };
}

const LIMITS: Record<keyof Inputs, [number, number]> = { staff: [1, 20000], daysPerWeek: [1, 5], uptake: [5, 100], price: [5, 20], share: [0, 20], employeeDeductions: [0, 70], employerExtra: [0, 40] };
/** Never trust numbers from the browser. */
export function parseInputs(raw: unknown): Inputs {
  const o = (raw ?? {}) as Record<string, unknown>;
  return Object.fromEntries((Object.keys(LIMITS) as (keyof Inputs)[]).map((k) => { const n = Number(o[k]); const [lo, hi] = LIMITS[k]; return [k, Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : DEFAULTS[k]]; })) as Inputs;
}
export const euro = (n: number, lang: "de" | "en" = "de", digits = 2) => new Intl.NumberFormat(lang === "de" ? "de-DE" : "en-IE", { style: "currency", currency: "EUR", minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n);

/** Where a new lead goes. Office lunch starts at 30 staff; the ideal customer has 50 or more. */
export function route(headcount: number, postcode: string) {
  const near = /^9[01]\d{3}$/.test(postcode);
  if (headcount < 30) return { route: "catering", task: "Send catering information", dueDays: 2 };
  if (near && headcount >= 50) return { route: "hot", task: "Contact today", dueDays: 0 };
  return { route: near ? "nurture" : "other city", task: near ? "Contact this week" : "Check whether we deliver there", dueDays: 3 };
}
