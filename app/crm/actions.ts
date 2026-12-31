"use server";
import { revalidatePath } from "next/cache"; import { redirect } from "next/navigation"; import { team } from "@/lib/auth"; import { LISTS, STAGES, type Company } from "@/lib/crm"; import { check, PERSONAS, personaFor, sequence, topTen, type Persona } from "@/lib/outreach";
const uuid = (v: unknown) => { const s = String(v); if (!/^[0-9a-f-]{36}$/i.test(s)) throw new Error("Unknown record"); return s; };
export async function saveCompany(f: FormData) {
  const { sb, name } = await team(), id = uuid(f.get("id")), stage = String(f.get("stage")); if (!(STAGES as readonly string[]).includes(stage)) throw new Error("Unknown stage");
  const { data: old } = await sb.from("companies").select("stage,do_not_contact").eq("id", id).single(); if (!old) throw new Error("Unknown record");
  const stop = f.has("do_not_contact"), row = { stage, notes: String(f.get("notes") ?? "").slice(0, 5000), interest_evidence: String(f.get("interest_evidence") ?? "").trim().slice(0, 2000) || null, do_not_contact: stop };
  const { error } = await sb.from("companies").update(row).eq("id", id);
  if (error) redirect(`/crm/companies/${id}?error=${error.code === "23514" ? "proof" : "save"}`);
  const said = [old.stage !== stage && `moved it from ${old.stage} to ${stage}`, old.do_not_contact !== stop && (stop ? "marked it do not contact" : "removed do not contact")].filter(Boolean).join(" and ");
  if (said) await sb.from("activity").insert({ who: name, what: said, company_id: id });
  revalidatePath("/crm", "layout"); redirect(`/crm/companies/${id}?saved=1`);
}
export async function toggleTask(f: FormData) { const { sb } = await team(); await sb.from("tasks").update({ done: f.get("done") === "1" }).eq("id", uuid(f.get("id"))); revalidatePath("/crm", "layout"); }
export async function signOut() { const { sb } = await team(); await sb.auth.signOut(); redirect("/login"); }
/** Loads the engine's result file. Stage, notes and "do not contact" are never overwritten by a new run. */
export async function importList(f: FormData) {
  const { sb, name } = await team(), file = f.get("file"); let rows: Record<string, unknown>[];
  try { rows = JSON.parse(await (file as File).text()); if (!Array.isArray(rows)) throw 0; } catch { redirect("/crm/import?error=file"); }
  const seen = new Set<string>(), body = rows.filter((r) => { const k = `${r?.city}|${r?.key}`; if (!r || typeof r.city !== "string" || typeof r.key !== "string" || typeof r.name !== "string" || !r.key || seen.has(k)) return false; seen.add(k); return true; }).slice(0, 5000).map((r) => ({
    city: r.city, key: r.key, name: String(r.name).trim(), website: typeof r.website === "string" ? r.website : null, score: Math.max(0, Math.min(100, Math.round(Number(r.score) || 0))),
    list: typeof r.list === "string" && r.list in LISTS ? r.list : null, signals: Array.isArray(r.signals) ? r.signals.map(String) : [], facts: r, checked_at: typeof r.checked_at === "string" ? r.checked_at : null }));
  if (!body.length) redirect("/crm/import?error=file");
  for (let n = 0; n < body.length; n += 100) { const { error } = await sb.from("companies").upsert(body.slice(n, n + 100), { onConflict: "city,key" }); if (error) { console.error("import", error.code); redirect("/crm/import?error=save"); } }
  await sb.from("activity").insert({ who: name, what: `imported ${body.length} companies` }); revalidatePath("/crm", "layout"); redirect(`/crm/import?done=${body.length}`);
}

/** Replaces open drafts only. Anything a person has already approved or rejected stays. */
export async function createDrafts(f: FormData) {
  const { sb, name } = await team(), id = f.get("id"), wanted = String(f.get("persona") ?? "");
  const q = sb.from("companies").select("*"), { data, error } = await (id ? q.eq("id", uuid(id)) : q.limit(5000)); if (error) throw new Error("The database did not answer");
  const list = id ? (data as Company[]) : topTen(data as Company[]); let made = 0;
  await Promise.all(list.map(async (c) => {
    if (!c.facts.contact?.name || c.do_not_contact) return;
    const { data: had } = await sb.from("messages").select("id,step,status").eq("company_id", c.id), kept = new Set((had ?? []).filter((m) => m.status !== "draft").map((m) => m.step));
    const fresh = sequence(c, wanted in PERSONAS ? (wanted as Persona) : personaFor(c)).filter((m) => !kept.has(m.step)).map((m) => ({ ...m, company_id: c.id }));
    await sb.from("messages").delete().eq("company_id", c.id).eq("status", "draft");
    if (fresh.length) { const { error: e } = await sb.from("messages").insert(fresh); if (e) throw new Error("The drafts could not be saved"); made += fresh.length; }
    if (c.stage === "Found") await sb.from("companies").update({ stage: "Researched" }).eq("id", c.id);
  }));
  await sb.from("activity").insert({ who: name, what: `created ${made} drafts${id ? "" : " for the top 10"}`, company_id: id ? uuid(id) : null });
  revalidatePath("/crm", "layout"); redirect(id ? `/crm/approvals?company=${id}` : "/crm/approvals");
}
/** A named person decides on every message. Approving never sends anything. */
export async function decide(f: FormData) {
  const { sb, name } = await team(), id = uuid(f.get("id")), what = String(f.get("do")), body_de = String(f.get("body_de") ?? "").trim().slice(0, 6000), body_en = String(f.get("body_en") ?? "").trim().slice(0, 6000);
  const { data: m } = await sb.from("messages").select("id,step,channel,company_id").eq("id", id).single(); if (!m) throw new Error("Unknown record");
  const back = (x = "") => redirect(`/crm/approvals?company=${m.company_id}${x}#m-${id}`);
  if (what === "reopen") { await sb.from("messages").update({ status: "draft", approved_by: null, approved_at: null }).eq("id", id); revalidatePath("/crm", "layout"); back(); }
  if (what === "approve") {
    const { data: c } = await sb.from("companies").select("do_not_contact").eq("id", m.company_id).single();
    if (c?.do_not_contact) back(`&error=stop&at=${id}`); if (!body_de || check({ ...m, body_de, body_en }).length) { await sb.from("messages").update({ body_de, body_en }).eq("id", id); revalidatePath("/crm", "layout"); back(`&error=check&at=${id}`); }
  }
  const status = what === "approve" ? "approved" : what === "reject" ? "rejected" : "draft";
  const { error } = await sb.from("messages").update({ body_de, body_en, status, approved_by: status === "draft" ? null : name, approved_at: status === "draft" ? null : new Date().toISOString() }).eq("id", id); if (error) back(`&error=save&at=${id}`);
  if (status !== "draft") await sb.from("activity").insert({ who: name, what: `${status} “${m.step}”`, company_id: m.company_id });
  const { data: left } = await sb.from("messages").select("id").eq("company_id", m.company_id).eq("status", "draft");
  if (status === "approved" && !left?.length) await sb.from("companies").update({ stage: "Approved" }).eq("id", m.company_id).eq("stage", "Researched");
  revalidatePath("/crm", "layout"); back();
}
