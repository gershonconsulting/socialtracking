// Social Tracking v0.14.0 — posting objective counts only OUR content (Publish). Pure, no database.
//   npx tsx --test tests/our-days.test.mts
import { test } from "node:test";
import assert from "node:assert/strict";
import * as M from "../src/lib/tracking/our-days";
import * as AT from "../src/lib/tracking/attainment";
const D: any = (M as any).ourRows ? M : (M as any).default;
const A: any = (AT as any).attainment ? AT : (AT as any).default;

const li = (n: string) => `https://www.linkedin.com/feed/update/urn:li:activity:${n}/`;
const row = (date: string, url: string, platform = "LINKEDIN"): any => ({ clientId: "c1", platform, publishedDateLocal: date, postUrl: url, externalPostId: null });
const del = (date: string, url: string, platform = "LINKEDIN", clientId = "c1") => ({ clientId, platform, postedAt: `${date}T15:00:00Z`, postUrl: url, externalPostId: null, text: null });
const days = (all: Record<string, number>, rows: any[], dels: any[], last = "2026-12-10") => D.ourPostedDays(all, D.ourRows("c1", rows, dels, last));

test("a December day with only a company-made post no longer counts", () => {
  const out = days({ "2026-12-02": 1 }, [row("2026-12-02", li("7000000000000000001"))], []);
  assert.deepEqual(out, {});
});

test("a December day with a Publish post counts, on its network", () => {
  const out = days({ "2026-12-03": 1 }, [row("2026-12-03", li("7000000000000000002"))], [del("2026-12-03", li("7000000000000000002"))]);
  assert.deepEqual(out, { "2026-12-03": 1 });
});

test("a Publish delivery not collected yet makes the day count", () => {
  const out = days({}, [], [del("2026-12-04", "https://x.com/acme/status/1999999999", "TWITTER")]);
  assert.deepEqual(out, { "2026-12-04": 2 });
});

test("days before the cut-over keep every collected post", () => {
  const out = days({ "2026-11-27": 3, "2026-12-01": 1 }, [row("2026-12-01", li("7000000000000000003"))], []);
  assert.deepEqual(out, { "2026-11-27": 3 });
});

test("another company's delivery never counts for this one", () => {
  const out = days({}, [], [del("2026-12-05", li("7000000000000000004"), "LINKEDIN", "c2")]);
  assert.deepEqual(out, {});
});

test("objective %: client posted every day, we delivered 3 of 5 -> 60%, not 100%", () => {
  const all: Record<string, number> = {}; const rows: any[] = []; const dels: any[] = [];
  ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11"].forEach((d, i) => {
    all[d] = 1; rows.push(row(d, li(`700000000000000001${i}`)));
    if (i < 3) dels.push(del(d, li(`700000000000000001${i}`)));
  });
  const posted = days(all, rows, dels, "2026-12-14");
  const a = A.attainment({ from: "2026-12-07", to: "2026-12-11", today: "2026-12-14", start: null, posted: (d: string) => !!posted[d], evidenceDate: "2026-12-14" });
  assert.equal(a.verified, 3); assert.equal(a.due, 5); assert.equal(a.rate, 0.6);
});

test("last post is our newest row; none when only the company posted", () => {
  assert.equal(D.lastOurRow(D.ourRows("c1", [row("2026-12-02", li("7000000000000000005"))], [], "2026-12-10")), null);
  const o = D.ourRows("c1", [row("2026-12-02", li("7000000000000000006")), row("2026-12-08", li("7000000000000000007"))],
    [del("2026-12-02", li("7000000000000000006")), del("2026-12-08", li("7000000000000000007"))], "2026-12-10");
  assert.equal(D.lastOurRow(o).publishedDateLocal, "2026-12-08");
});
