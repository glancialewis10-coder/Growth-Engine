export const STAGES = ["Found", "Researched", "Approved", "Contacted", "In conversation", "Qualified", "Tasting booked", "Won", "Not now"] as const;
export const LISTS: Record<string, string> = { target: "Target", "canteen alternative": "Has a canteen", "branch office": "Branch office", "check headcount": "Check headcount", "too small": "Too small" };
type Fact = { value?: string | number; source?: string; quote?: string } | null;
export type Facts = { address?: Fact; staff?: (NonNullable<Fact> & { on_site?: number | null; basis?: string; at_least_50?: boolean }) | null; industry?: Fact; canteen?: Fact; food?: Fact; move?: Fact; contact?: { name?: string; role?: string; source?: string } | null; openings?: number; note?: string; score_lines?: { part: string; points: number; max: number; why: string }[]; ads?: { title?: string; url?: string }[] };
export type Company = { id: string; city: string; key: string; name: string; website: string | null; score: number; list: string | null; signals: string[]; facts: Facts; stage: (typeof STAGES)[number]; interest_evidence: string | null; notes: string | null; do_not_contact: boolean; checked_at: string | null };
/** Links come from the open web, so only ordinary web addresses are ever made clickable. */
export const safeUrl = (u?: string | null) => (u && /^https?:\/\//i.test(u) ? u : null);
export const staffText = (f: Facts) => (f.staff?.on_site ? `About ${f.staff.on_site}` : f.staff?.at_least_50 ? "50 or more" : "Unknown");
export const day = (d: string | null) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Berlin" }) : "");
