import "@fontsource-variable/bricolage-grotesque"; import "@fontsource-variable/instrument-sans"; import "./globals.css";
import type { Metadata } from "next";
export const metadata: Metadata = { title: "Mittagessen-Rechner 2027", description: "Was kostet ein Zuschuss zum Mittagessen Ihr Unternehmen? Mit den Werten für 2027.", robots: { index: false } };
export default function Layout({ children }: { children: React.ReactNode }) { return <html lang="de"><body>{children}</body></html>; }
