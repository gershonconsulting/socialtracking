/**
 * Posting days under the Publish-only rule (v0.14.0, Olivier 2026-12-10):
 * "Until now we are tracking everything posted and do a % on our objective. The
 * reason the % is over 100 is because we count content that the client posts
 * too, not us. Now that we have Publish we should only count OUR content."
 *
 * The posting objective (dashboard ring, per-company %, squares, Summary and the
 * matrix feed) asks "did the company post that weekday?". From PUBLISH_ONLY_FROM
 * on, for a CAMPAIGN or INTERNAL company, a day counts only when Publish
 * delivered a post that day (collected or not yet); a post the company made
 * itself no longer makes the day count. Earlier days keep every collected post.
 * Matching = published.ts (same as the reports). Pure, no database.
 */
import { PUBLISH_ONLY_FROM, splitOurWork, type DeliveryRow } from "@/lib/published";

export interface DayPostRow {
  clientId: string;
  platform: string;
  publishedDateLocal: string;
  postUrl: string | null;
  externalPostId?: string | null;
}

const bit = (platform: string) => (platform === "LINKEDIN" ? 1 : platform === "TWITTER" ? 2 : 0);

/** Our rows of one company from the cut-over on: matched Publish posts + deliveries not collected yet. */
export function ourRows(clientId: string, rowsFromCutoff: DayPostRow[], deliveries: DeliveryRow[], last: string, cutoff = PUBLISH_ONLY_FROM): DayPostRow[] {
  const make = (d: DeliveryRow, date: string): DayPostRow => ({
    clientId, platform: String(d.platform), publishedDateLocal: date, postUrl: d.postUrl, externalPostId: d.externalPostId,
  });
  const mine = rowsFromCutoff.filter((r) => r.clientId === clientId && r.publishedDateLocal >= cutoff);
  return splitOurWork<DayPostRow>(clientId, mine, deliveries, make, { first: cutoff, last }, cutoff).ours;
}

/**
 * `postedAll` = every collected posting day ("YYYY-MM-DD" → 1 LinkedIn, 2 X, 3 both).
 * Returns the same map where the days from the cut-over on come from OUR rows only.
 */
export function ourPostedDays(postedAll: Record<string, number>, ours: DayPostRow[], cutoff = PUBLISH_ONLY_FROM): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [d, v] of Object.entries(postedAll)) if (d < cutoff) out[d] = v;
  for (const r of ours) {
    if (r.publishedDateLocal < cutoff) continue;
    const b = bit(r.platform);
    if (b) out[r.publishedDateLocal] = (out[r.publishedDateLocal] ?? 0) | b;
  }
  return out;
}

/** Newest of our rows (date, then LinkedIn first), or null. */
export function lastOurRow(ours: DayPostRow[]): DayPostRow | null {
  let best: DayPostRow | null = null;
  for (const r of ours) if (bit(r.platform) && (!best || r.publishedDateLocal > best.publishedDateLocal)) best = r;
  return best;
}
