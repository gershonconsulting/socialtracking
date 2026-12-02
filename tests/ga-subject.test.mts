// v0.9.4 — Gershon.AI email subject standard on the monthly mails. Pure unit test, no DB.
// Run: npx tsx tests/ga-subject.test.mts
import assert from "node:assert/strict";
import * as GM from "../src/lib/email/ga-subject.ts";
import * as SM from "../src/lib/reports/monthly/subjects.ts";
const G = ((GM as any).gaSubject ? GM : (GM as any).default) as typeof GM;
const S = ((SM as any).monthlyCompanySubject ? SM : (SM as any).default) as typeof SM;
const win = { name: "November", y: 2026 };
let n = 0;
const eq = (a: unknown, b: unknown) => { assert.equal(a, b); n++; };

eq(G.gaSubject("Social", "", "X", [null, "", false, "a"]), "Social by Gershon.AI - Gershon Consulting - X - a");
eq(S.monthlyCompanySubject(win, { name: "VALOS", pct: 224 }), "Social by Gershon.AI - VALOS - November 2026 results - 224% of posting objective");
eq(S.monthlyCompanySubject(win, { name: "WALLIX", pct: null }), "Social by Gershon.AI - WALLIX - November 2026 results");
eq(S.monthlyCategorySubject(win, { key: "CAMPAIGN", label: "Campaigns", totals: { posts: 120, eng: 3400, pct: 96 } }),
  "Social by Gershon.AI - All clients - Campaigns November 2026 report - 96% of posting objective · 120 posts · 3,400 engagements");
eq(S.monthlyCategorySubject(win, { key: "INTERNAL", label: "Internal", totals: { posts: 5, eng: 10, pct: null } }),
  "Social by Gershon.AI - Gershon Consulting - Internal November 2026 report - 5 posts · 10 engagements");
eq(S.monthlyCompetitionSubject(win, { totals: { posts: 80 } }),
  "Social by Gershon.AI - Gershon Consulting - Competition November 2026 report - what we can learn · 80 competitor posts");
eq(G.withSubjectFooter("<html><body><p>x</p></body></html>", "Held, not sent to client").includes("Held, not sent to client</div></body>"), true);
for (const s of [S.monthlyCompanySubject(win, { name: "VALOS", pct: 1 })]) eq(/^\[|GC |TEST|—/.test(s), false);
console.log(`ok: ga-subject ${n}/${n}`);
