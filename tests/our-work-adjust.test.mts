// Social Tracking v0.11.0 — dashboard under the Publish-only rule. Pure, no database.
//   npx tsx --test tests/our-work-adjust.test.mts
import { test } from "node:test";
import assert from "node:assert/strict";
import * as M from "../src/lib/our-work-adjust";
const A: any = (M as any).buildAdjust ? M : (M as any).default;

const li = (n: string) => `https://www.linkedin.com/feed/update/urn:li:activity:${n}/`;
const row = (id: string, date: string, url: string, likes = 5): any => ({
  id, clientId: "c1", platform: "LINKEDIN", publishedDateLocal: date, postUrl: url, externalPostId: null,
  postTextSnippet: "text " + id, likeCount: likes, commentCount: 1, shareCount: 0, viewCount: 10,
});
const del = (date: string, url: string) => ({ clientId: "c1", platform: "LINKEDIN", postedAt: `${date}T15:00:00Z`, postUrl: url, externalPostId: null });

test("a December post published through Publish counts: nothing removed, last post is its day", () => {
  const a = A.buildAdjust("c1", [row("a", "2026-12-03", li("7000000000000000001"))], [del("2026-12-03", li("7000000000000000001"))], "2026-11-20", "2026-12-09");
  assert.equal(a.removed.length, 0); assert.equal(a.added.length, 0); assert.equal(a.company.length, 0);
  assert.equal(a.lastOurDate, "2026-12-03");
});

test("a December post NOT through Publish leaves the totals (removed) and appears in the company list", () => {
  const a = A.buildAdjust("c1", [row("b", "2026-12-04", li("7000000000000000002"), 9)], [], "2026-11-20", "2026-12-09");
  assert.equal(a.removed.length, 1); assert.equal(a.removed[0].likes, 9); assert.equal(a.removed[0].date, "2026-12-04");
  assert.equal(a.company.length, 1); assert.equal(a.company[0].snippet, "text b"); assert.equal(a.added.length, 0);
  assert.equal(a.lastOurDate, "2026-11-20", "last post falls back to the last collected day before December");
});

test("a Publish delivery not collected yet is added to the totals", () => {
  const a = A.buildAdjust("c1", [], [del("2026-12-05", li("7000000000000000003"))], null, "2026-12-09");
  assert.equal(a.added.length, 1); assert.equal(a.added[0].date, "2026-12-05"); assert.equal(a.removed.length, 0);
  assert.equal(a.lastOurDate, "2026-12-05");
});

test("November is unchanged: posts before the cut-over are never removed", () => {
  const a = A.buildAdjust("c1", [row("n", "2026-11-30", li("7000000000000000004"))], [], "2026-11-30", "2026-12-09");
  assert.equal(a.removed.length, 0); assert.equal(a.company.length, 0); assert.equal(a.lastOurDate, "2026-11-30");
});

test("mixed December: only the company-made post leaves, Publish post stays", () => {
  const rows = [row("a", "2026-12-02", li("7000000000000000005")), row("b", "2026-12-06", li("7000000000000000006"))];
  const a = A.buildAdjust("c1", rows, [del("2026-12-02", li("7000000000000000005"))], null, "2026-12-09");
  assert.deepEqual(a.company.map((c: any) => c.id), ["b"]);
  assert.equal(a.removed.length, 1); assert.equal(a.lastOurDate, "2026-12-02");
});
