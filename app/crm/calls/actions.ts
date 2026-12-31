"use server";
import { revalidatePath } from "next/cache"; import { team } from "@/lib/auth"; import { DUE, readResult, readTurns } from "@/lib/calls";
/** Called from the browser during and after the call. The same call id is only ever stored once. */
export async function saveCall(input: { companyId: string; callId: string; result: unknown; turns: unknown }) {
  const { sb, name } = await team(), id = String(input.companyId), call = String(input.callId); if (!/^[0-9a-f-]{36}$/i.test(id) || !/^[\w-]{5,80}$/.test(call)) return { ok: false as const };
  const { data: c } = await sb.from("companies").select("id,name").eq("id", id).maybeSingle(); if (!c) return { ok: false as const };
  const r = readResult(input.result), turns = readTurns(input.turns), { data: old } = await sb.from("calls").select("id,outcome").eq("external_id", call).maybeSingle();
  const row = { company_id: id, external_id: call, simulated: true, ...(turns.length ? { transcript: turns } : {}), ...(r ? { outcome: r.outcome, summary: r.summary, next_step: r.next_step, objections: r.objections } : old ? {} : { summary: "The call ended before there was a result." }) };
  const { error } = old ? await sb.from("calls").update(row).eq("id", old.id) : await sb.from("calls").insert(row); if (error) { console.error("call", error.code); return { ok: false as const }; }
  if (r && !old?.outcome) {
    if (DUE[r.outcome] !== null) await sb.from("tasks").insert({ company_id: id, title: `Simulation: ${r.next_step || r.outcome}`.slice(0, 200), due: new Date(Date.now() + DUE[r.outcome]! * 864e5).toISOString().slice(0, 10) });
    await sb.from("activity").insert({ who: name, what: `finished a simulated call: ${r.outcome}`, company_id: id });
  }
  revalidatePath("/crm", "layout"); return { ok: true as const, result: r };
}
