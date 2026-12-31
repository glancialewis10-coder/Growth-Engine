import { redirect } from "next/navigation"; import Submit from "../submit"; import { client } from "@/lib/auth";
export const metadata = { title: "Sign in", other: { google: "notranslate" } };
const MSG: Record<string, string> = { setup: "The database is not connected yet.", team: "This account is not on the team list.", wrong: "Email or password is not right. Try again." };
async function signIn(f: FormData) { "use server"; const sb = await client(); const { error } = await sb.auth.signInWithPassword({ email: String(f.get("email") ?? ""), password: String(f.get("password") ?? "") }); redirect(error ? "/login?error=wrong" : "/crm"); }
export default async function Page({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return <main className="wrap page" lang="en"><h1>Growth engine</h1><form action={signIn} style={{ maxWidth: 380 }}><label>Email<input name="email" type="email" required autoComplete="username" /></label><label>Password<input name="password" type="password" required autoComplete="current-password" /></label>{error && <p className="err" role="alert">{MSG[error] ?? MSG.wrong}</p>}<Submit busy="Signing in…">Sign in</Submit></form></main>;
}
