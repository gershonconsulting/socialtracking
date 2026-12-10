/**
 * Server side of the per-network grid: turns one company's collected posts and Publish
 * deliveries into day flags (see network-grid.ts for the rules). Pure, but it imports
 * lib/published.ts, so it must not be imported from a client component.
 */
import { etDate, postKey, type DeliveryRow } from "../published";
import { F_COLLECTED, F_DELIVERED, F_MATCHED, netOf, type CollectedRow, type Net, type NetFlags } from "./network-grid";

/** Flags of ONE company from its collected posts and its Publish deliveries. */
export function buildNetFlags(posts: CollectedRow[], deliveries: DeliveryRow[]): NetFlags {
  const out: NetFlags = { LINKEDIN: {}, TWITTER: {} };
  const keys: Record<Net, Set<string>> = { LINKEDIN: new Set(), TWITTER: new Set() };
  for (const p of posts) {
    const n = netOf(p.platform);
    if (!n) continue;
    out[n][p.publishedDateLocal] = (out[n][p.publishedDateLocal] ?? 0) | F_COLLECTED;
    for (const k of [postKey(p.externalPostId), postKey(p.postUrl)]) if (k) keys[n].add(k);
  }
  for (const d of deliveries) {
    const n = netOf(d.platform);
    if (!n || !d.postedAt) continue;
    const day = etDate(new Date(d.postedAt as Date | string));
    const byId = [postKey(d.externalPostId), postKey(d.postUrl)].some((k) => k && keys[n].has(k));
    const sameDay = ((out[n][day] ?? 0) & F_COLLECTED) !== 0;
    out[n][day] = (out[n][day] ?? 0) | F_DELIVERED | (byId || sameDay ? F_MATCHED : 0);
  }
  return out;
}
