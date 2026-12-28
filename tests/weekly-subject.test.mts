// v0.14.2 — the weekly report's subject follows the Gershon.AI standard. Pure, no database.
//   npx tsx --test tests/weekly-subject.test.mts
import { test } from "node:test";
import assert from "node:assert/strict";
import * as WM from "../src/lib/reports/weekly";
const W: any = (WM as any).weekWindow ? WM : (WM as any).default;

const company = (id: string, name: string, posts: number, perWeek: number) => ({
  id, name, type: "CAMPAIGN", active: true, posts, li: posts, x: 0, eng: 0, days: posts, perWeek, pct: Math.round((100 * posts) / perWeek), top: null,
  companyPosts: 0, companyEng: 0, companyTop: null,
});
const subject = (companies: any[]) =>
  W.weeklyModel({ publishOnlyFrom: "2026-12-01", win: W.weekWindow("2026-12-21"), companies, perDay: [0, 0, 0, 0, 0, 0, 0], prevPosts: 0, arenas: [] }, "test").subject;

test("tool, client, report and week, then the figures", () => {
  assert.equal(subject([company("a", "A", 5, 5), company("b", "B", 1, 5)]),
    "Social Tracking by Gershon.AI - All clients - Weekly report Dec 21 – Dec 27 - Grade C · 60% of objective · 6 posts");
});

test("no active campaign: no percentage, and nothing says false or null", () => {
  assert.equal(subject([]), "Social Tracking by Gershon.AI - All clients - Weekly report Dec 21 – Dec 27 - Grade — · 0 posts");
});
