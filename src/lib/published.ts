/**
 * "Our work" = what Gershon published through Publish. Olivier, 2026-12-01 and
 * 2026-12-08: "we should only consider the content we create from Publish; the
 * content created by the company is not part of our job."
 *
 * From PUBLISH_ONLY_FROM on, a campaign/internal company's posts count as OUR
 * work only when a Publish delivery (ScheduledPost, status POSTED) matches them.
 * Everything else the tracker collected from the company page is shown apart as
 * "Posted by the company (not our work)" and never enters our totals or grades.
 * Before that date the old rule (every collected post) still applies so earlier
 * months keep their numbers.
 *
 * Same rules as Social's feed GET /api/report/promote?resource=published
 * (social: src/lib/promote/published.ts): ET day of postedAt, a delivery finds its
 * collected post by the LinkedIn activity id / X status id of externalPostId or
 * postUrl. The feed itself returns only totals and the top 10 posts, which is not
 * enough to list every post of a month, so Social Tracking reads the same
 * ScheduledPost rows from the shared database (spec §5 bridge) and applies the
 * same matching. Its totals can be cross-checked against the feed with
 * PROMOTE_API_KEY (see crossCheckAgainstFeed). Nothing here needs a new secret.
 *
 * Pure except loadDeliveries(). Do not move PUBLISH_ONLY_FROM without Olivier.
 */
import rawDb from "@/lib/db-raw";

export const PUBLISH_ONLY_FROM = "2026-12-01";
/** Client types whose posts Gershon publishes. Competitors, prospects and other companies are only observed. */
export const OUR_WORK_TYPES = ["CAMPAIGN", "INTERNAL"];
export const isOurWork = (clientType: string) => OUR_WORK_TYPES.includes(clientType);

export interface DeliveryRow {
  clientId: string | null;
  platform: string;
  postedAt: Date | string | null;
  postUrl: string | null;
  externalPostId: string | null;
  text: string | null;
}

export interface TrackedRow {
  clientId: string;
  platform: string;
  publishedDateLocal: string;
  postUrl: string | null;
  externalPostId?: string | null;
}

const etFmt = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" });
export const etDate = (d: Date): string => etFmt.format(d);

/** LinkedIn activity id / X status id out of a URL or id, so a delivery finds its collected post. */
export function postKey(s: string | null | undefined): string {
  if (!s) return "";
  const v = String(s);
  const li = v.match(/(?:activity|share|ugcPost)[:-](\d{10,})/i);
  if (li) return `li:${li[1]}`;
  const x = v.match(/status(?:es)?\/(\d{5,})/i);
  if (x) return `x:${x[1]}`;
  if (/^\d{10,}$/.test(v)) return `id:${v}`;
  return v.toLowerCase().replace(/[?#].*$/, "").replace(/\/+$/, "");
}

export interface Split<T> { ours: T[]; company: T[] }

/**
 * Splits ONE company's collected rows. `make` builds a row for a Publish delivery the
 * tracker has not collected (yet), so our count equals the number of deliveries.
 */
export function splitOurWork<T extends TrackedRow>(
  clientId: string,
  rows: T[],
  deliveries: DeliveryRow[],
  make: (d: DeliveryRow, date: string) => T,
  range: { first: string; last: string },
  cutoff = PUBLISH_ONLY_FROM,
): Split<T> {
  const ours: T[] = [], company: T[] = [];
  const mine = deliveries
    .filter((d) => d.clientId === clientId && d.postedAt)
    .map((d) => ({ d, date: etDate(new Date(d.postedAt as Date | string)) }))
    .filter((x) => x.date >= cutoff && x.date >= range.first && x.date <= range.last);
  const byKey = new Map<string, number>();
  mine.forEach((x, i) => { for (const k of [postKey(x.d.externalPostId), postKey(x.d.postUrl)]) if (k) byKey.set(k, i); });
  const matched = new Set<number>();
  for (const r of rows) {
    if (r.publishedDateLocal < cutoff) { ours.push(r); continue; }
    const hit = byKey.get(postKey(r.externalPostId)) ?? byKey.get(postKey(r.postUrl));
    if (hit != null) { matched.add(hit); ours.push(r); } else company.push(r);
  }
  mine.forEach((x, i) => { if (!matched.has(i)) ours.push(make(x.d, x.date)); });
  return { ours, company };
}

/** Publish deliveries (POSTED) of these companies for the range; empty when the range ends before the cutoff. */
export async function loadDeliveries(clientIds: string[], first: string, last: string, cutoff = PUBLISH_ONLY_FROM): Promise<DeliveryRow[]> {
  if (!clientIds.length || last < cutoff) return [];
  const gte = new Date(`${first < cutoff ? cutoff : first}T00:00:00Z`); gte.setUTCDate(gte.getUTCDate() - 1);
  const lt = new Date(`${last}T00:00:00Z`); lt.setUTCDate(lt.getUTCDate() + 2);
  return (await rawDb.scheduledPost.findMany({
    where: { clientId: { in: clientIds }, status: "POSTED", postedAt: { gte, lt } },
    select: { clientId: true, platform: true, postedAt: true, postUrl: true, externalPostId: true, text: true },
  })) as DeliveryRow[];
}

/** Cross-check of our count against Social's feed; used only when PROMOTE_API_KEY (and optional SOCIAL_API_URL) are set. */
export async function crossCheckAgainstFeed(clientId: string, from: string, to: string): Promise<{ checked: boolean; feedPosts?: number }> {
  const key = process.env.PROMOTE_API_KEY;
  if (!key) return { checked: false };
  const base = (process.env.SOCIAL_API_URL || "https://social.gershon.ai").replace(/\/+$/, "");
  try {
    const res = await fetch(`${base}/api/report/promote?resource=published&clientId=${encodeURIComponent(clientId)}&from=${from}&to=${to}`, { headers: { Authorization: `Bearer ${key}` } });
    if (!res.ok) return { checked: false };
    const body = (await res.json()) as { data?: { totals?: { posts?: number } } };
    return { checked: true, feedPosts: body?.data?.totals?.posts };
  } catch { return { checked: false }; }
}

/**
 * Applies the rule to many companies at once (dashboard, activity, compliance). Only CAMPAIGN/INTERNAL
 * companies are filtered; every other row passes through as ours. Unmatched Publish deliveries become rows via `make`.
 */
export async function splitByClient<T extends TrackedRow>(
  clients: Array<{ id: string; clientType?: string | null }>,
  rows: T[],
  range: { first: string; last: string },
  make: (d: DeliveryRow, date: string, clientId: string) => T,
): Promise<Split<T>> {
  const gated = clients.filter((c) => isOurWork(c.clientType ?? "")).map((c) => c.id);
  const gatedSet = new Set(gated);
  const deliveries = await loadDeliveries(gated, range.first, range.last);
  const ours: T[] = [], company: T[] = [];
  const byClient = new Map<string, T[]>();
  for (const r of rows) {
    if (!gatedSet.has(r.clientId)) { ours.push(r); continue; }
    const a = byClient.get(r.clientId) ?? []; a.push(r); byClient.set(r.clientId, a);
  }
  for (const id of gated) {
    const s = splitOurWork(id, byClient.get(id) ?? [], deliveries, (d, date) => make(d, date, id), range);
    ours.push(...s.ours); company.push(...s.company);
  }
  return { ours, company };
}
