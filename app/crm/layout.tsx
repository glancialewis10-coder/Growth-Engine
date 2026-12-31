import "./crm.css"; import Nav from "./nav"; import { team } from "@/lib/auth"; import { signOut } from "./actions";
export const metadata = { title: "Growth engine", robots: { index: false }, other: { google: "notranslate" } };
export default async function Layout({ children }: { children: React.ReactNode }) {
  const { name } = await team();
  return <div className="crm" lang="en"><nav className="side" aria-label="Main"><strong>Growth engine</strong><Nav /><a href="/">Calculator</a><form action={signOut}><button className="link">Sign out</button></form><small>{name}</small></nav><main className="main">{children}</main></div>;
}
