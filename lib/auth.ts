import "server-only"; import { createServerClient } from "@supabase/ssr"; import { cookies } from "next/headers"; import { redirect } from "next/navigation"; import { cache } from "react";
export async function client() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY; if (!url || !key) redirect("/login?error=setup");
  const jar = await cookies();
  return createServerClient(url, key, { cookies: { getAll: () => jar.getAll(), setAll: (all) => { try { all.forEach((c) => jar.set(c.name, c.value, c.options)); } catch { /* pages cannot set cookies; proxy.ts refreshes them */ } } } });
}
/** Every CRM page and action goes through here. The database checks the same rule again on its own. */
export const team = cache(async () => {
  const sb = await client(), { data } = await sb.auth.getUser(); if (!data.user?.email) redirect("/login");
  const { data: me } = await sb.from("team").select("name,email").limit(1).maybeSingle(); if (!me) redirect("/login?error=team");
  return { sb, name: (me.name || me.email) as string };
});
