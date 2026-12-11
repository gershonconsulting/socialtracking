/**
 * Networks we post on, per company (v0.13.0 — Olivier, 2026-12-10, after PhiTech showed a
 * full red X line although nothing is published for it on X).
 *
 * A network we do not post on for a company is not shown in "Who posted when".
 *   - Explicit choice: OrgSetting `posting_networks` = { "companies": { "<clientId>": ["LINKEDIN"] } },
 *     edited on the company page ("Networks we post on"). No schema change.
 *   - No choice saved: automatic — a network counts when Publish delivered or scheduled a post on
 *     it in the last PUBLISH_WINDOW_DAYS days, or the tracker collected a post on it in the grid
 *     window. When nothing qualifies, LinkedIn is shown (never an empty company).
 *
 * resolveServed() and tallyPublish() are pure — tests/networks.test.mts.
 */
import rawDb from "@/lib/db-raw";
import { NETS, netOf, type Net } from "@/lib/tracking/network-grid";

const KEY = "posting_networks";
export const PUBLISH_WINDOW_DAYS = 90;

export interface PublishFacts { delivered: number; upcoming: number; lastDelivered: string | null }
export type PublishByNet = Record<Net, PublishFacts>;
export const emptyPublish = (): PublishByNet => ({
  LINKEDIN: { delivered: 0, upcoming: 0, lastDelivered: null },
  TWITTER: { delivered: 0, upcoming: 0, lastDelivered: null },
});

export function cleanNets(v: unknown): Net[] | null {
  if (!Array.isArray(v)) return null;
  const out = NETS.filter((n) => v.includes(n));
  return out.length ? out : null;
}

export interface Served { nets: Net[]; source: "set" | "auto"; auto: Net[] }

/** Explicit choice wins; otherwise the networks with Publish or collected activity; otherwise LinkedIn. */
export function resolveServed(explicit: Net[] | null | undefined, publish: PublishByNet, collected: Record<Net, boolean>): Served {
  const active = NETS.filter((n) => publish[n].delivered > 0 || publish[n].upcoming > 0 || collected[n]);
  const auto: Net[] = active.length ? active : ["LINKEDIN"];
  const set = cleanNets(explicit);
  return set ? { nets: set, source: "set", auto } : { nets: auto, source: "auto", auto };
}

export interface PublishGroup { clientId: string | null; platform: string; status: string; count: number; lastPostedAt: Date | string | null }

/** Rows of ScheduledPost grouped by company, network and status → facts per company. */
export function tallyPublish(groups: PublishGroup[]): Map<string, PublishByNet> {
  const out = new Map<string, PublishByNet>();
  for (const g of groups) {
    const n = netOf(g.platform);
    if (!g.clientId || !n) continue;
    const p = out.get(g.clientId) ?? emptyPublish();
    if (g.status === "POSTED") {
      p[n].delivered += g.count;
      const d = g.lastPostedAt ? new Date(g.lastPostedAt).toISOString() : null;
      if (d && (!p[n].lastDelivered || d > p[n].lastDelivered)) p[n].lastDelivered = d;
    } else if (g.status === "SCHEDULED") p[n].upcoming += g.count;
    out.set(g.clientId, p);
  }
  return out;
}

export async function loadPublishFacts(clientIds: string[], now = new Date()): Promise<Map<string, PublishByNet>> {
  if (!clientIds.length) return new Map();
  const since = new Date(now.getTime() - PUBLISH_WINDOW_DAYS * 86_400_000);
  const rows = await rawDb.scheduledPost.groupBy({
    by: ["clientId", "platform", "status"],
    where: { clientId: { in: clientIds }, status: { in: ["POSTED", "SCHEDULED"] }, scheduledAt: { gte: since } },
    _count: { _all: true },
    _max: { postedAt: true },
  });
  return tallyPublish(rows.map((r) => ({ clientId: r.clientId, platform: r.platform, status: r.status, count: r._count._all, lastPostedAt: r._max.postedAt })));
}

export async function readNetworkChoices(orgId: string): Promise<Record<string, Net[]>> {
  const row = await rawDb.orgSetting.findUnique({ where: { organizationId_key: { organizationId: orgId, key: KEY } } });
  if (!row) return {};
  try {
    const v = JSON.parse(row.value);
    const out: Record<string, Net[]> = {};
    for (const [id, nets] of Object.entries(v?.companies || {})) { const c = cleanNets(nets); if (c) out[id] = c; }
    return out;
  } catch {
    return {};
  }
}

/** Saves one company's choice; `null` goes back to automatic. */
export async function saveNetworkChoice(orgId: string, clientId: string, nets: Net[] | null): Promise<void> {
  const companies = await readNetworkChoices(orgId);
  const c = cleanNets(nets);
  if (c) companies[clientId] = c; else delete companies[clientId];
  const value = JSON.stringify({ companies });
  await rawDb.orgSetting.upsert({
    where: { organizationId_key: { organizationId: orgId, key: KEY } },
    update: { value },
    create: { organizationId: orgId, key: KEY, value },
  });
}
