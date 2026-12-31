"use client";
import Link from "next/link"; import { usePathname } from "next/navigation";
const ITEMS = [["/crm", "Overview"], ["/crm/companies", "Companies"], ["/crm/approvals", "Approve messages"], ["/crm/calls", "Simulated calls"], ["/crm/creatives", "Creatives"], ["/crm/inbound", "Inbound leads"], ["/crm/import", "Import list"]];
export default function Nav() { const p = usePathname(); return <>{ITEMS.map(([h, t]) => <Link key={h} href={h} aria-current={(h === "/crm" ? p === h : p.startsWith(h)) ? "page" : undefined}>{t}</Link>)}</>; }
