// Social Tracking v0.12.0 — "Who posted when", one line per network (lib/tracking/network-grid.ts).
//   npx tsx --test tests/network-grid.test.mts
import { test } from "node:test";
import assert from "node:assert/strict";
import * as GM from "../src/lib/tracking/network-grid";
import * as BM from "../src/lib/tracking/network-grid-build";
import * as PM from "../src/lib/published";
const G: any = (GM as any).netCell ? GM : (GM as any).default;
const B: any = (BM as any).buildNetFlags ? BM : (BM as any).default;
const P: any = (PM as any).PUBLISH_ONLY_FROM ? PM : (PM as any).default;
const { lastWeekdays, netCell, netRow, netOf, GRID_PUBLISH_ONLY_FROM } = G;
const { buildNetFlags } = B;

const LI = "https://www.linkedin.com/feed/update/urn:li:activity:7400000000000000001";
const del = (platform: string, iso: string, postUrl: string | null = null) => ({ clientId: "c", platform, postedAt: iso, postUrl, externalPostId: null, text: null });
const post = (platform: string, d: string, postUrl: string | null = null) => ({ platform, publishedDateLocal: d, postUrl });
const o = { campaignStart: "2026-11-01", evidenceDate: "2026-12-10" };

test("cut-over day is the same as the reports'", () => {
  assert.equal(GRID_PUBLISH_ONLY_FROM, P.PUBLISH_ONLY_FROM);
});

test("no Saturdays or Sundays, today excluded, oldest first", () => {
  const d = lastWeekdays("2026-12-10", 20); // Thu 10 Dec
  assert.equal(d.length, 20);
  assert.equal(d[19], "2026-12-09");
  assert.equal(d[0], "2026-11-12");
  for (const x of d) assert.ok(![0, 6].includes(new Date(x + "T00:00:00Z").getUTCDay()), x);
  assert.equal(lastWeekdays("2026-12-07", 1)[0], "2026-12-04"); // Monday → Friday
});

test("networks are told apart, X is Twitter", () => {
  assert.equal(netOf("LINKEDIN"), "LINKEDIN");
  assert.equal(netOf("x"), "TWITTER");
  assert.equal(netOf("TWITTER"), "TWITTER");
  assert.equal(netOf("FACEBOOK"), null);
});

test("green: Publish delivered and the post was collected (by id, even on another day)", () => {
  const f = buildNetFlags([post("LINKEDIN", "2026-12-04", LI)], [del("LINKEDIN", "2026-12-03T15:00:00Z", LI)]);
  assert.equal(netCell(f.LINKEDIN, "2026-12-03", o), "collected");
  assert.equal(netCell(f.TWITTER, "2026-12-03", o), "missing"); // the X line is judged on its own
});

test("green: delivered and a post collected that day on that network, ids differ", () => {
  const f = buildNetFlags([post("TWITTER", "2026-12-03", "https://x.com/a/status/111111")], [del("X", "2026-12-03T15:00:00Z", "https://x.com/a/status/222222")]);
  assert.equal(netCell(f.TWITTER, "2026-12-03", o), "collected");
});

test("orange: delivered, nothing collected", () => {
  const f = buildNetFlags([], [del("LINKEDIN", "2026-12-03T15:00:00Z", LI)]);
  assert.equal(netCell(f.LINKEDIN, "2026-12-03", o), "uncollected");
  // ...even when the account was never read
  assert.equal(netCell(f.LINKEDIN, "2026-12-03", { ...o, evidenceDate: null }), "uncollected");
});

test("red: not posted and the account was read after that day; grey when it was not", () => {
  const f = buildNetFlags([], []);
  assert.equal(netCell(f.LINKEDIN, "2026-12-03", o), "missing");
  assert.equal(netCell(f.LINKEDIN, "2026-12-03", { ...o, evidenceDate: "2026-12-03" }), "unknown");
  assert.equal(netCell(f.LINKEDIN, "2026-12-03", { ...o, evidenceDate: null }), "unknown");
});

test("from the cut-over a post the company made itself is not ours: red", () => {
  const f = buildNetFlags([post("LINKEDIN", "2026-12-03", LI)], []);
  assert.equal(netCell(f.LINKEDIN, "2026-12-03", o), "missing");
});

test("before the cut-over any collected post counts: green", () => {
  const f = buildNetFlags([post("LINKEDIN", "2026-11-20", LI)], []);
  assert.equal(netCell(f.LINKEDIN, "2026-11-20", o), "collected");
  assert.equal(netCell(f.LINKEDIN, "2026-11-19", o), "missing");
});

test("delivery day is the New York day", () => {
  const f = buildNetFlags([], [del("LINKEDIN", "2026-12-04T02:30:00Z", LI)]); // 21:30 ET on Dec 3
  assert.equal(netCell(f.LINKEDIN, "2026-12-03", o), "uncollected");
  assert.equal(netCell(f.LINKEDIN, "2026-12-04", o), "missing");
});

test("row count: posted = green + orange, days before the campaign start are not due", () => {
  const days = ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"];
  const f = buildNetFlags([post("LINKEDIN", "2026-12-02", LI)], [del("LINKEDIN", "2026-12-02T15:00:00Z", LI), del("LINKEDIN", "2026-12-03T15:00:00Z")]);
  const r = netRow(f.LINKEDIN, days, { campaignStart: "2026-12-02", evidenceDate: "2026-12-04" });
  assert.deepEqual(r.cells, ["off", "collected", "uncollected", "unknown"]);
  assert.equal(r.posted, 2);
  assert.equal(r.due, 3);
});
