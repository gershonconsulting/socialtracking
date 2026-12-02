/**
 * Monthly report subjects - Gershon.AI standard (v0.9.4). TOOL is "Social" (product Social Tracking).
 *   Social by Gershon.AI - All clients - Campaigns November 2026 report - 96% of posting objective · 120 posts · 3,400 engagements
 *   Social by Gershon.AI - VALOS - November 2026 results - 224% of posting objective
 *   Social by Gershon.AI - Gershon Consulting - Competition November 2026 report - what we can learn · 80 competitor posts
 */
import { gaSubject } from "@/lib/email/ga-subject";

export const SUBJECT_TOOL = "Social";
const fmt = (n: number) => Math.round(n).toLocaleString("en-US");
type Win = { name: string; y: number };

export function monthlyCategorySubject(win: Win, m: { key: string; label: string; totals: { posts: number; eng: number; pct: number | null } }): string {
  const client = m.key === "INTERNAL" ? "Gershon Consulting" : "All clients";
  return gaSubject(SUBJECT_TOOL, client, `${m.label} ${win.name} ${win.y} report`, [
    m.totals.pct != null && `${m.totals.pct}% of posting objective`,
    `${fmt(m.totals.posts)} posts`,
    `${fmt(m.totals.eng)} engagements`,
  ]);
}

export function monthlyCompanySubject(win: Win, m: { name: string; pct: number | null }): string {
  return gaSubject(SUBJECT_TOOL, m.name, `${win.name} ${win.y} results`, [m.pct != null && `${m.pct}% of posting objective`]);
}

export function monthlyCompetitionSubject(win: Win, m: { totals: { posts: number } }): string {
  return gaSubject(SUBJECT_TOOL, "Gershon Consulting", `Competition ${win.name} ${win.y} report`, ["what we can learn", `${fmt(m.totals.posts)} competitor posts`]);
}
