// Social Tracking v0.10.0 — "our work" = posts published through Publish (from 2026-12-01). Pure, no database.
//   npx tsx --test tests/published.test.mts
import { test } from "node:test";
import assert from "node:assert/strict";
import * as PM from "../src/lib/published";
const P: any = (PM as any).splitOurWork ? PM : (PM as any).default;

const row = (id: string, date: string, url: string, platform = "LINKEDIN") => ({ id, clientId: "c1", platform, publishedDateLocal: date, postUrl: url, externalPostId: null as string | null });
const mk = (d: any, date: string) => ({ id: "pub", clientId: d.clientId, platform: d.platform, publishedDateLocal: date, postUrl: d.postUrl, externalPostId: d.externalPostId });
const li = (n: string) => `https://www.linkedin.com/feed/update/urn:li:activity:${n}/`;
const range = { first: "2026-11-30", last: "2026-12-06" };

test("before the cutoff every collected post is still ours", () => {
  const r = P.splitOurWork("c1", [row("a", "2026-11-30", li("7000000000000000001"))], [], mk, range);
  assert.equal(r.ours.length, 1); assert.equal(r.company.length, 0);
});

test("from the cutoff, only posts matching a Publish delivery are ours; the rest is the company's", () => {
  const rows = [row("a", "2026-12-02", li("7000000000000000002")), row("b", "2026-12-03", li("7000000000000000003"))];
  // 2026-12-02 15:00 UTC = 10:00 ET
  const deliveries = [{ clientId: "c1", platform: "LINKEDIN", postedAt: "2026-12-02T15:00:00Z", postUrl: li("7000000000000000002"), externalPostId: null, text: "ours" }];
  const r = P.splitOurWork("c1", rows, deliveries, mk, range);
  assert.deepEqual(r.ours.map((x: any) => x.id), ["a"]);
  assert.deepEqual(r.company.map((x: any) => x.id), ["b"]);
});

test("a delivery the tracker has not collected yet still counts, on its New York day", () => {
  // 2026-12-04 02:30 UTC = Dec 3, 21:30 ET
  const deliveries = [{ clientId: "c1", platform: "TWITTER", postedAt: "2026-12-04T02:30:00Z", postUrl: "https://x.com/gershon/status/1900000000000000001", externalPostId: null, text: "x post" }];
  const r = P.splitOurWork("c1", [], deliveries, mk, range);
  assert.equal(r.ours.length, 1); assert.equal(r.ours[0].publishedDateLocal, "2026-12-03"); assert.equal(r.company.length, 0);
});

test("a delivery matches its collected post by external id too, and is counted once", () => {
  const rows = [{ ...row("a", "2026-12-02", ""), externalPostId: "urn:li:activity:7000000000000000009" }];
  const deliveries = [{ clientId: "c1", platform: "LINKEDIN", postedAt: "2026-12-02T15:00:00Z", postUrl: null, externalPostId: "urn:li:activity:7000000000000000009", text: "t" }];
  const r = P.splitOurWork("c1", rows, deliveries, mk, range);
  assert.equal(r.ours.length, 1); assert.equal(r.company.length, 0);
});

test("other companies' deliveries and days outside the range are ignored", () => {
  const deliveries = [
    { clientId: "other", platform: "LINKEDIN", postedAt: "2026-12-02T15:00:00Z", postUrl: li("7000000000000000011"), externalPostId: null, text: "x" },
    { clientId: "c1", platform: "LINKEDIN", postedAt: "2026-12-20T15:00:00Z", postUrl: li("7000000000000000012"), externalPostId: null, text: "x" },
  ];
  const r = P.splitOurWork("c1", [], deliveries, mk, range);
  assert.equal(r.ours.length, 0);
});

test("the rule only covers campaign and internal companies, and starts on 2026-12-01", () => {
  assert.equal(P.PUBLISH_ONLY_FROM, "2026-12-01");
  assert.ok(P.isOurWork("CAMPAIGN") && P.isOurWork("INTERNAL"));
  assert.ok(!P.isOurWork("COMPETITION") && !P.isOurWork("PROSPECT") && !P.isOurWork("CLIENT"));
});

test("no PROMOTE_API_KEY: the feed cross-check is skipped, nothing is printed or thrown", async () => {
  const had = process.env.PROMOTE_API_KEY; delete process.env.PROMOTE_API_KEY;
  assert.deepEqual(await P.crossCheckAgainstFeed("c1", "2026-12-01", "2026-12-07"), { checked: false });
  if (had) process.env.PROMOTE_API_KEY = had;
});

test("December: a client whose posts were all published outside Publish shows 0 of ours, no error (v0.10.0)", () => {
  const rows = [row("a", "2026-12-02", li("7000000000000000021")), row("b", "2026-12-05", li("7000000000000000022"))];
  const r = P.splitOurWork("c1", rows, [], mk, range);
  assert.equal(r.ours.length, 0); assert.equal(r.company.length, 2);
});

test("months before December 2026 are unchanged, even if Publish deliveries exist", () => {
  const nov = { first: "2026-11-01", last: "2026-11-30" };
  const rows = [row("a", "2026-11-10", li("7000000000000000031")), row("b", "2026-11-20", li("7000000000000000032"))];
  const deliveries = [{ clientId: "c1", platform: "LINKEDIN", postedAt: "2026-11-10T15:00:00Z", postUrl: li("7000000000000000031"), externalPostId: null, text: "t" }];
  const r = P.splitOurWork("c1", rows, deliveries, mk, nov);
  assert.deepEqual(r.ours.map((x: any) => x.id), ["a", "b"]); assert.equal(r.company.length, 0);
});
