// Social Tracking v0.13.0 — networks we post on + company / personal page.
//   npx tsx --test tests/networks.test.mts
import { test } from "node:test";
import assert from "node:assert/strict";
import * as NM from "../src/lib/campaigns/networks";
import * as GM from "../src/lib/tracking/network-grid";
const N: any = (NM as any).resolveServed ? NM : (NM as any).default;
const G: any = (GM as any).pageKind ? GM : (GM as any).default;
const { resolveServed, tallyPublish, cleanNets, emptyPublish } = N;
const { pageKind } = G;
const none = { LINKEDIN: false, TWITTER: false };

test("PhiTech case: LinkedIn collected, nothing on X → the X line is not shown", () => {
  const s = resolveServed(undefined, emptyPublish(), { LINKEDIN: true, TWITTER: false });
  assert.deepEqual(s.nets, ["LINKEDIN"]);
  assert.equal(s.source, "auto");
});

test("automatic: Publish delivered or scheduled on a network makes it count", () => {
  const p = emptyPublish(); p.TWITTER.upcoming = 2; p.LINKEDIN.delivered = 5;
  assert.deepEqual(resolveServed(null, p, none).nets, ["LINKEDIN", "TWITTER"]);
});

test("automatic with no activity at all: LinkedIn, never an empty company", () => {
  assert.deepEqual(resolveServed(undefined, emptyPublish(), none).nets, ["LINKEDIN"]);
});

test("a saved choice wins over the automatic one, both ways", () => {
  const p = emptyPublish(); p.TWITTER.delivered = 3; p.LINKEDIN.delivered = 3;
  const off = resolveServed(["LINKEDIN"], p, none);
  assert.deepEqual(off.nets, ["LINKEDIN"]); assert.equal(off.source, "set"); assert.deepEqual(off.auto, ["LINKEDIN", "TWITTER"]);
  assert.deepEqual(resolveServed(["TWITTER", "LINKEDIN"], emptyPublish(), none).nets, ["LINKEDIN", "TWITTER"]);
});

test("a saved choice with nothing valid in it falls back to automatic", () => {
  assert.equal(cleanNets([]), null);
  assert.equal(cleanNets(["FACEBOOK"]), null);
  assert.equal(resolveServed([], emptyPublish(), { LINKEDIN: false, TWITTER: true }).source, "auto");
});

test("Publish tally: delivered, scheduled and last delivery per network; X is Twitter", () => {
  const m = tallyPublish([
    { clientId: "c", platform: "LINKEDIN", status: "POSTED", count: 4, lastPostedAt: "2026-12-08T15:00:00Z" },
    { clientId: "c", platform: "LINKEDIN", status: "SCHEDULED", count: 2, lastPostedAt: null },
    { clientId: "c", platform: "X", status: "POSTED", count: 1, lastPostedAt: "2026-12-01T15:00:00Z" },
    { clientId: null, platform: "LINKEDIN", status: "POSTED", count: 9, lastPostedAt: null },
    { clientId: "c", platform: "FACEBOOK", status: "POSTED", count: 9, lastPostedAt: null },
  ]);
  const c = m.get("c");
  assert.deepEqual(c.LINKEDIN, { delivered: 4, upcoming: 2, lastDelivered: "2026-12-08T15:00:00.000Z" });
  assert.equal(c.TWITTER.delivered, 1);
  assert.equal(m.size, 1);
});

test("company page or personal page, from the LinkedIn address", () => {
  assert.equal(pageKind(["https://www.linkedin.com/company/phitech-bioinformatics"]), "company");
  assert.equal(pageKind(["https://www.linkedin.com/showcase/amphasys-bioprocessing/"]), "company");
  assert.equal(pageKind(["https://www.linkedin.com/in/alexandre-rouleau/"]), "personal");
  assert.equal(pageKind([null]), "company");
  assert.equal(pageKind([]), "company");
});
