import { confirmLead } from "@/lib/store";
export async function POST(req: Request) {
  const f = await req.formData(), token = String(f.get("token") ?? ""), lang = f.get("lang") === "en" ? "en" : "de";
  const ok = /^[0-9a-f-]{36}$/i.test(token) && (await confirmLead(token));
  return new Response(null, { status: 303, headers: { Location: `/bestaetigen?done=${ok ? 1 : 0}&lang=${lang}` } });
}
