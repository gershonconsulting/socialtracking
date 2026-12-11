/**
 * "Who posted when", one line per network (v0.12.0 — Olivier, 2026-12-10:
 * "two lines per company, one for LinkedIn and one for Twitter. Green posted
 * and collected, Orange posted not collected, Red not posted, Grey not
 * collected. Remove the Saturdays and Sundays").
 *
 * Every weekday of one company on one network is exactly one of:
 *   collected   (green)  — posted, and the tracker collected a post that day
 *   uncollected (orange) — Publish delivered a post, the tracker has not collected it
 *   missing     (red)    — not posted, and the account was read after that day
 *   unknown     (grey)   — not posted as far as we know, but the account was not
 *                          read after that day (or is not tracked): not collected
 *   off                  — before the campaign start
 *
 * "Posted" follows the Publish-only rule of lib/published.ts: from
 * PUBLISH_ONLY_FROM a day is posted only when Publish delivered on it (a post the
 * company made itself is not our work); before it, any collected post counts.
 * A delivery is "collected" when its post id matches a collected post, or a post
 * was collected on that network that same day (LinkedIn share ids and activity
 * ids differ, so the id alone would leave false oranges).
 *
 * Pure, no I/O, browser-safe — tests/network-grid.test.mts. The flags are built on the
 * server by network-grid-build.ts.
 */
import { addDays, isWeekday } from "./attainment";

/**
 * Same day as PUBLISH_ONLY_FROM in lib/published.ts (a test keeps them equal). Repeated here
 * because this file is used in the browser and published.ts reaches the database.
 */
export const GRID_PUBLISH_ONLY_FROM = "2026-12-01";

export type Net = "LINKEDIN" | "TWITTER";
export const NETS: Net[] = ["LINKEDIN", "TWITTER"];
export type NetCell = "collected" | "uncollected" | "missing" | "unknown" | "off";
/** day → bit 1 a post was collected · bit 2 Publish delivered · bit 4 that delivery is collected */
export type NetFlags = Record<Net, Record<string, number>>;
export const F_COLLECTED = 1, F_DELIVERED = 2, F_MATCHED = 4;

export interface CollectedRow { platform: string; publishedDateLocal: string; postUrl: string | null; externalPostId?: string | null }

export function netOf(platform: string | null | undefined): Net | null {
  const p = String(platform ?? "").toUpperCase();
  if (p.includes("LINKEDIN")) return "LINKEDIN";
  if (p === "X" || p.includes("TWITTER")) return "TWITTER";
  return null;
}

/** The last `n` weekdays before `today` (today is not over yet), oldest first. */
export function lastWeekdays(today: string, n = 20): string[] {
  const days: string[] = [];
  for (let d = addDays(today, -1); days.length < n; d = addDays(d, -1)) if (isWeekday(d)) days.unshift(d);
  return days;
}

export function netCell(
  flags: Record<string, number> | undefined,
  day: string,
  o: { campaignStart: string | null; evidenceDate: string | null; cutoff?: string },
): NetCell {
  if (o.campaignStart && day < o.campaignStart) return "off";
  const f = flags?.[day] ?? 0;
  const cutoff = o.cutoff ?? GRID_PUBLISH_ONLY_FROM;
  if (f & F_DELIVERED) return f & (F_MATCHED | F_COLLECTED) ? "collected" : "uncollected";
  if (day < cutoff && f & F_COLLECTED) return "collected";
  // Covered only when the account was read AFTER that day (same rule as attainment.ts).
  return o.evidenceDate && day < o.evidenceDate ? "missing" : "unknown";
}

export interface NetRow { cells: NetCell[]; posted: number; due: number }

export function netRow(flags: Record<string, number> | undefined, days: string[], o: Parameters<typeof netCell>[2]): NetRow {
  const cells = days.map((d) => netCell(flags, d, o));
  const posted = cells.filter((c) => c === "collected" || c === "uncollected").length;
  return { cells, posted, due: cells.filter((c) => c !== "off").length };
}

export type PageKind = "company" | "personal";

/**
 * Company page or personal page (v0.13.0, Olivier 2026-12-10: "we have company pages and
 * personal pages, we should be able to see the difference"). Read from the tracked LinkedIn
 * address: linkedin.com/in/… is a person; /company/, /showcase/ and /school/ are pages. A
 * company with no LinkedIn address is treated as a company page.
 */
export function pageKind(linkedinUrls: Array<string | null | undefined>): PageKind {
  const urls = linkedinUrls.filter((u): u is string => !!u).map((u) => u.toLowerCase());
  if (urls.some((u) => /linkedin\.com\/(company|showcase|school)\//.test(u))) return "company";
  return urls.some((u) => /linkedin\.com\/in\//.test(u)) ? "personal" : "company";
}
