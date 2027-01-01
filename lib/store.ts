import "server-only"; import { createClient } from "@supabase/supabase-js"; import { appendFile, mkdir } from "node:fs/promises";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_KEY;
/** Server only. The service key skips row security, so it never reaches the browser. */
export const db = url && key ? createClient(url, key, { auth: { persistSession: false } }) : null;
export type Lead = { name: string; company: string; email: string; headcount: number; postcode: string; answers: object; consent_text: string | null; route: string };

export async function saveLead(lead: Lead, task: { title: string; dueDays: number }) {
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!db && url && anon) {
    // Without the secret key the site can add a lead but never read one back, so there is no confirmation link for further emails.
    const { data, error } = await createClient(url, anon, { auth: { persistSession: false } }).rpc("submit_lead", { p_name: lead.name, p_company: lead.company, p_email: lead.email, p_headcount: lead.headcount, p_postcode: lead.postcode, p_answers: lead.answers, p_consent_text: lead.consent_text, p_route: lead.route, p_task: task.title, p_due_days: task.dueDays });
    if (error) throw error; return { id: String(data ?? ""), confirm_token: null };
  }
  if (!db) {
    if (process.env.NODE_ENV === "production" && !process.env.LOCAL_DEMO) throw new Error("Database is not connected");
    const id = crypto.randomUUID(), confirm_token = crypto.randomUUID(); await mkdir(".data", { recursive: true }); await appendFile(".data/leads.jsonl", JSON.stringify({ id, confirm_token, ...lead, task }) + "\n"); return { id, confirm_token };
  }
  const { data, error } = await db.from("inbound_leads").insert(lead).select("id, confirm_token").single(); if (error) throw error;
  const due = new Date(Date.now() + task.dueDays * 864e5).toISOString().slice(0, 10);
  const [a, b] = await Promise.all([db.from("tasks").insert({ inbound_id: data.id, title: `${task.title}: ${lead.company}`, due }), db.from("activity").insert({ who: "Calculator", what: `New lead: ${lead.company} (${lead.route})` })]);
  if (a.error || b.error) console.error("lead saved, but its task or log entry failed", a.error?.message, b.error?.message);
  return data as { id: string; confirm_token: string | null };
}
export async function setFollowUp(id: string, status: string) {
  if (!db && url && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY && status === "sent") { const { error } = await createClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } }).rpc("mark_follow_up_sent", { p_lead: id }); if (error) console.error(error.message); return; }
  if (db) { const { error } = await db.from("inbound_leads").update({ follow_up_status: status }).eq("id", id); if (error) console.error(error.message); } }
/** The email tick only counts after the person confirms from their own inbox. */
export async function confirmLead(token: string) {
  if (!db) return false;
  const { data, error } = await db.from("inbound_leads").update({ email_consent: true, confirmed_at: new Date().toISOString() }).eq("confirm_token", token).not("consent_text", "is", null).is("confirmed_at", null).select("id");
  return !error && data.length === 1;
}
