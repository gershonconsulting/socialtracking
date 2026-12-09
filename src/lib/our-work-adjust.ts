/**
 * Dashboard figures under the Publish-only rule (v0.11.0, Olivier 2026-12-09).
 *
 * The dashboard totals come from database aggregates over EVERY collected post. For a CAMPAIGN or
 * INTERNAL company, from 2026-12-01 on, the posts the company made itself (no matching Publish
 * delivery) must leave those totals, and a Publish delivery not collected yet must count. This
 * module works out that difference per company: `removed` (company-made posts, to subtract),
 * `added` (uncollected Publish deliveries, to add) and `company` (the list shown apart as
 * "Posted by the company (not our work)"). Pure part: buildAdjust(). Matching = published.ts.
 */
import prisma from "@/lib/db";
import { PUBLISH_ONLY_FROM, etDate, isOurWork, loadDeliveries, splitOurWork, type DeliveryRow } from "@/lib/published";

export interface Fact { platform: string; date: string; likes: number; comments: number; shares: number; views: number }
export interface CompanyPostItem { id: string; platform: string; date: string; url: string | null; snippet: string; likes: number; comments: number; shares: number }
export interface ClientAdjust {
  removed: Fact[];
  added: Fact[];
  company: CompanyPostItem[];
  /** Newest day of OUR work (Publish from the cut-over, otherwise the last collected day before it). */
  lastOurDate: string | null;
}

export interface PostRow {
  id: string;
  clientId: string;
  platform: string;
  publishedDateLocal: string;
  postUrl: string | null;
  externalPostId: string | null;
  postTextSnippet: string | null;
  likeCount: number;
  commentCount: number;
  shareCount: number;
  viewCount: number;
}

const fact = (r: PostRow): Fact => ({ platform: r.platform, date: r.publishedDateLocal, likes: r.likeCount, comments: r.commentCount, shares: r.shareCount, views: r.viewCount });

/** Pure: one company's rows from the cut-over on + its Publish deliveries. */
export function buildAdjust(
  clientId: string,
  rows: PostRow[],
  deliveries: DeliveryRow[],
  lastBefore: string | null,
  last: string,
): ClientAdjust {
  const make = (d: DeliveryRow, date: string): PostRow => ({
    id: "publish:" + (d.externalPostId || d.postUrl || date), clientId, platform: d.platform, publishedDateLocal: date,
    postUrl: d.postUrl, externalPostId: d.externalPostId, postTextSnippet: null, likeCount: 0, commentCount: 0, shareCount: 0, viewCount: 0,
  });
  const s = splitOurWork<PostRow>(clientId, rows, deliveries, make, { first: PUBLISH_ONLY_FROM, last });
  const company = [...s.company].sort((a, b) => b.publishedDateLocal.localeCompare(a.publishedDateLocal));
  const oursDates = s.ours.map((r) => r.publishedDateLocal).sort();
  return {
    removed: s.company.map(fact),
    added: s.ours.filter((r) => r.id.startsWith("publish:")).map(fact),
    company: company.map((r) => ({
      id: r.id, platform: r.platform, date: r.publishedDateLocal, url: r.postUrl, snippet: (r.postTextSnippet ?? "").slice(0, 200),
      likes: r.likeCount, comments: r.commentCount, shares: r.shareCount,
    })),
    lastOurDate: oursDates.length ? oursDates[oursDates.length - 1] : lastBefore,
  };
}

/** Adjustments for every CAMPAIGN/INTERNAL company in `clients`; empty map before the cut-over or when none. */
export async function loadAdjust(clients: Array<{ id: string; clientType?: string | null }>, now = new Date()): Promise<Map<string, ClientAdjust>> {
  const out = new Map<string, ClientAdjust>();
  const gated = clients.filter((c) => isOurWork(c.clientType ?? "")).map((c) => c.id);
  const last = etDate(now);
  if (!gated.length || last < PUBLISH_ONLY_FROM) return out;
  const [rows, deliveries, before] = await Promise.all([
    prisma.socialPost.findMany({
      where: { clientId: { in: gated }, publishedDateLocal: { gte: PUBLISH_ONLY_FROM } },
      select: { id: true, clientId: true, platform: true, publishedDateLocal: true, postUrl: true, externalPostId: true, postTextSnippet: true, likeCount: true, commentCount: true, shareCount: true, viewCount: true },
    }),
    loadDeliveries(gated, PUBLISH_ONLY_FROM, last),
    prisma.socialPost.groupBy({ by: ["clientId"], where: { clientId: { in: gated }, publishedDateLocal: { lt: PUBLISH_ONLY_FROM } }, _max: { publishedDateLocal: true } }),
  ]);
  const beforeM = new Map(before.map((r) => [r.clientId, r._max.publishedDateLocal ?? null]));
  const byClient = new Map<string, PostRow[]>();
  for (const r of rows) {
    const a = byClient.get(r.clientId) ?? []; a.push({ ...r, platform: String(r.platform) }); byClient.set(r.clientId, a);
  }
  for (const id of gated) out.set(id, buildAdjust(id, byClient.get(id) ?? [], deliveries, beforeM.get(id) ?? null, last));
  return out;
}
