// Social Tracking v0.13.0 — report calendar: one line per network, weekdays only.
//   npx tsx --test tests/report-calendar.test.mts
import { test } from "node:test";
import assert from "node:assert/strict";
import * as CM from "../src/lib/reports/monthly/calendar";
import * as OM from "../src/lib/reports/monthly/onepage";
const C: any = (CM as any).calendarDays ? CM : (CM as any).default;
const O: any = (OM as any).onePageHtml ? OM : (OM as any).default;

// November 2026: Sun 1 … Mon 30. 21 weekdays.
const cal = (rows: any[]) => ({ calendar: { title: "Your posting days", rows, year: 2026, month: 10, dim: 30 } });
const days = (o: Record<number, number>) => Array.from({ length: 30 }, (_, i) => o[i + 1] ?? 0);
const view = (rows: any[]) => ({ eyebrow: "", title: "November 2026", who: "Amphasys", headline: "", lead: "", big: null, tiles: [], wins: [], top: [], footer: "", ...cal(rows) });

test("Monday to Friday only, with the weekday letter", () => {
  const d = C.calendarDays(cal([]));
  assert.equal(d.length, 21);
  assert.ok(!d.includes(1) && !d.includes(7) && !d.includes(28));
  assert.equal(d[0], 2);
  assert.equal(C.dayLetter(cal([]), 2), "M");
  assert.equal(C.dayLetter(cal([]), 6), "F");
});

test("X line only when X had a post that month", () => {
  assert.deepEqual(C.calendarLines({ days: days({ 3: 1 }) }).map((l: any) => l.label), ["LinkedIn"]);
  assert.deepEqual(C.calendarLines({ days: days({ 3: 1, 4: 2 }) }).map((l: any) => l.label), ["LinkedIn", "X"]);
});

test("e-mail: two lines, a day posted on both networks is green on each line, never red", () => {
  const html = O.onePageHtml(view([{ name: "Amphasys", sub: "1 LinkedIn · 4 X", value: "5 days", good: false, days: days({ 11: 1, 12: 3, 13: 2 }) }]), "s");
  const block = html.slice(html.indexOf("Your posting days"));
  assert.ok(block.includes(">LinkedIn</td>") && block.includes(">X</td>"));
  assert.ok(block.includes('rowspan="2"'));
  const green = (block.match(/background:#16a34a;border-radius:3px/g) || []).length;
  assert.equal(green, 4); // LinkedIn: 11, 12 · X: 12, 13
  assert.ok(!block.includes("both"));
  const cal0 = block.slice(0, block.indexOf("</table>"));
  assert.ok(!cal0.includes("#FE1B04"));
});

test("PDF still builds with the new calendar", () => {
  const pdf = O.onePagePdf(view([{ name: "Amphasys", sub: "1 LinkedIn · 4 X", value: "5 days", good: false, days: days({ 11: 1, 12: 3 }) }]));
  assert.ok(pdf.bytes().byteLength > 500);
});
