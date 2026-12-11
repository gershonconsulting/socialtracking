/**
 * Networks we post on for one company (v0.13.0) — lib/campaigns/networks.ts.
 *
 * GET → { served, source, auto, pageKind, publish, accounts }
 * PUT { networks: ["LINKEDIN","TWITTER"] | null } → saves the choice (null = automatic)
 */
export const runtime = "edge";

import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { UserRole } from "@prisma/client";
import { requireRole } from "@/lib/auth";
import { requireOrgId } from "@/lib/competitors/store";
import { cleanNets, emptyPublish, loadPublishFacts, readNetworkChoices, resolveServed, saveNetworkChoice } from "@/lib/campaigns/networks";
import { pageKind } from "@/lib/tracking/network-grid";

const GRID_DAYS = 45;

function fail(err: unknown) {
  const message = err instanceof Error ? err.message : "Could not load";
  const status = message === "FORBIDDEN" ? 403 : message === "NO_ORGANIZATION" || message === "UNAUTHORIZED" ? 401 : 500;
  return NextResponse.json({ success: false, error: message === "FORBIDDEN" ? "You do not have permission to do this" : message }, { status });
}

async function describe(id: string) {
  const company = await prisma.client.findUnique({
    where: { id },
    select: { id: true, platformConnections: { where: { platform: { in: ["LINKEDIN", "TWITTER"] } }, select: { platform: true, externalAccountUrl: true, isEnabled: true } } },
  });
  if (!company) return null;
  const orgId = await requireOrgId();
  const since = new Date(Date.now() - GRID_DAYS * 86_400_000).toISOString().slice(0, 10);
  const [facts, choices, collected] = await Promise.all([
    loadPublishFacts([id]),
    readNetworkChoices(orgId),
    prisma.socialPost.groupBy({ by: ["platform"], where: { clientId: id, platform: { in: ["LINKEDIN", "TWITTER"] }, publishedDateLocal: { gte: since } }, _count: { _all: true } }),
  ]);
  const publish = facts.get(id) ?? emptyPublish();
  const has = (n: string) => collected.some((c) => String(c.platform) === n && c._count._all > 0);
  const served = resolveServed(choices[id], publish, { LINKEDIN: has("LINKEDIN"), TWITTER: has("TWITTER") });
  const accounts = company.platformConnections.map((c) => ({ platform: String(c.platform), url: c.externalAccountUrl, enabled: c.isEnabled }));
  return {
    orgId,
    data: {
      served: served.nets, source: served.source, auto: served.auto, publish, accounts,
      pageKind: pageKind(accounts.filter((a) => a.platform === "LINKEDIN").map((a) => a.url)),
    },
  };
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const d = await describe(id);
    if (!d) return NextResponse.json({ success: false, error: "Company not found" }, { status: 404 });
    return NextResponse.json({ success: true, data: d.data });
  } catch (e) {
    return fail(e);
  }
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireRole(UserRole.OPERATIONS);
    const { id } = await params;
    const body = (await req.json().catch(() => ({}))) as { networks?: unknown };
    const before = await describe(id);
    if (!before) return NextResponse.json({ success: false, error: "Company not found" }, { status: 404 });
    if (body.networks !== null && !cleanNets(body.networks)) {
      return NextResponse.json({ success: false, error: "Choose at least one network, or send null for automatic" }, { status: 400 });
    }
    await saveNetworkChoice(before.orgId, id, body.networks === null ? null : cleanNets(body.networks));
    const after = await describe(id);
    return NextResponse.json({ success: true, data: after!.data });
  } catch (e) {
    return fail(e);
  }
}
