"use server";
import { revalidatePath } from "next/cache"; import { redirect } from "next/navigation"; import { team } from "@/lib/auth"; import { LISTS, STAGES } from "@/lib/crm";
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
