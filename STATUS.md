# socialtracking status

Last updated: 2026-12-24

## v0.15.0 — Dashboard standard (2027-01-01)
- ✅ 2027-01-01 (Olivier: Campaign's dashboard display is "the norm for ALL dashboard of ALL our platform dashboards and summaries"): raised tiles, numbers that count up, dials next to percentages, bars that grow. Shared file ga-dash.js, copied unchanged from gershonconsulting/campaign docs/dashboard-standard. Display only, no figure changes. ❌ Not yet seen on the live site with real data.

## Deploy route
Merge to `main` here, then run workflow `deploy-siblings.yml` in the **social** repo on branch `deploy/socialtracking`
(workflow_dispatch or a push to that branch). It builds socialtracking@main and deploys Cloudflare Pages `gershon-socialtracking`
→ https://socialtracking.gershon.ai. It never runs prisma db push.
Live check: `GET https://socialtracking.gershon.ai/api/ping` → `version`, `build`.

## v0.14.3 — New registration alert (2026-12-30)
- ✅ every self-registration emails report@ (name, email, company domain, country): lib/signup-alert.ts, called from linkedin-login-flow.ts (Olivier 2026-12-30). Never blocks the sign-in; one email per account. ❌ First real registration not seen yet.

## v0.14.1 — Next.js security upgrade + tests gate the deploy (2026-12-24)
- ✅ next / eslint-config-next 15.0.3 -> 15.5.31, next-auth 4.24.11 -> 4.24.15, plain `npm audit fix`. No schema change, no feature change.
- `overrides`: @cloudflare/next-on-pages caps Next at 15.5.2; the override lets the deploy's `npm ci` accept 15.5.31. wrangler pinned to 4.81.1 (already locked): newer 4.x refuses Node 20, which the deploy uses.
- ✅ `npm test` (scripts/run-tests.mjs): 64 tests; remote-collect* skipped (needs a database). It runs as `prebuild`, so a failing test stops the deploy build in the social repo (checked: exit 1). New .github/workflows/ci.yml for PRs and main.
- Checked on Node 20 from a clean copy: npm ci, tsc, tests, next-on-pages build; served locally: /dashboard -> /login, /api/clients 401 without a real session, /login renders.
- ❌ Merge, then deploy from the social repo (branch deploy/socialtracking). ❌ Left: jspdf 2 -> 4 and jspdf-autotable 3 -> 5 (major), build-tool advisories with no fix.

## v0.14.0 (2026-12-10) — posting objective counts only OUR content (Publish)
- Olivier 2026-12-10: "the % is over 100 because we count content that the client posts too, not us. Now that we have Publish we should only count OUR content."
- ✅ `loadBook()` (src/lib/tracking/book.ts): from 2026-12-01, for CAMPAIGN/INTERNAL companies, a weekday counts toward the objective only when Publish delivered a post that day (collected or not yet). Rule in `src/lib/tracking/our-days.ts` (pure; matching = published.ts). Changes the /dashboard ring, per-company %, squares, needs-attention, 12-month chart (December on), "last post", and /summary. Days before Dec 1 keep every collected post.
- ✅ `/api/matrix-stats` (weekly Client Platform Matrix feed) uses the same rule.
- Tests: tests/our-days.test.mts 7/7 (+ attainment 10, network-grid 11, our-work-adjust 5, published 9, weekly 6); tsc ✅; next build ✅ (link check included).
- ❌ Not seen live with real data yet. Expect December % to DROP for companies whose Publish deliveries are missing in ScheduledPost (PhiTech, WALLIX, Amphasys Bioprocessing were red in the v0.12.0 grid).
- ❌ Reports (weekly, monthly, one-pager) measure POSTS vs target, counting LinkedIn and X separately: a day delivered on both networks = 2 posts against a 5/week target, so those % can still pass 100 with only our content. Not changed; needs Olivier's call (cap at 100, or count days).
- ❌ `/api/campaigns/monthly` and posting alerts read DailyCompliance (Publish-only since v0.11.0 engine); their fallback "derived" basis still reads every collected post.
## v0.13.0 (2026-12-10) — networks we post on, company / personal page, report calendar per network — ❌ not deployed yet
- Olivier 2026-12-10: PhiTech showed a full red X line although nothing is published for it on X → "1 and 2. We have company pages and personal pages, we should be able to see the difference", then "Same thing for the report" (screenshot of "Your posting days").
- ✅ Networks we post on (`src/lib/campaigns/networks.ts`, OrgSetting `posting_networks`, no schema change): explicit choice per company on the company page (card "Networks we post on", API `/api/clients/[id]/networks` GET/PUT); with no choice it is automatic = Publish delivered or scheduled on the network in the last 90 days, or a post collected in the last 45 days, else LinkedIn. "Who posted when" only shows the networks we post on.
- ✅ The card also shows what Publish did per network in the last 90 days (delivered, last delivery, scheduled) and the tracked account.
- ✅ Company page / Personal page label under each name in "Who posted when" and on the company page: personal = tracked LinkedIn address is linkedin.com/in/…
- ✅ Monthly report calendar (e-mail, PDF, web one-pager; `src/lib/reports/monthly/onepage.ts`, `calendar.ts`): one line per network, Monday to Friday only, weekday letter + day number, posted day green, no "both" cell. X line only when X had a post that month. THIS CHANGES WHAT CLIENTS RECEIVE (asked for by Olivier 2026-12-10); a day without a post stays plain grey (positives-only rule kept, no red/orange in client mail).
- Tests: networks 7, report-calendar 4, network-grid 11 + attainment, weekly-report, published, our-work-adjust all pass; tsc ✅; next build ✅. Sample e-mail and PDF rendered and looked at.
- The dashboard objective % counts only Publish posts since v0.14.0; a day still counts once for LinkedIn or X, and a network switched off only hides its line.
- ❌ Weekend posts no longer appear in the report calendar (they still count in the "N days" figure).

## v0.12.0 (2026-12-10) — "Who posted when": one line per network — MERGED and DEPLOYED ✅ (PR #13, live /api/ping version 0.12.0 build 84)
- Olivier 2026-12-10: "two lines per company, one for LinkedIn and one for Twitter. Both in the same line is confusing. Green posted and collected, Orange posted not collected, Red not posted, Grey not collected. Place the days and remove the Saturdays and Sundays."
- ✅ Dashboard grid (PostingCalendar in `src/components/tracking/dashboard-client.tsx`): each company has a LinkedIn line and an X (Twitter) line, each with its own count; header shows weekday + day number + month; Monday to Friday only.
- ✅ Rules in `src/lib/tracking/network-grid.ts` (browser-safe) and `network-grid-build.ts` (server): green = Publish delivered and a post was collected (same id, or a post collected that day on that network); orange = Publish delivered, nothing collected; red = not posted and that network's account was read after the day; grey = not posted as far as we know and the account was not read after the day (or no account tracked). From 2026-12-01 a post the company made itself is not ours (red); before, any collected post is green.
- ✅ Data: `loadBook()` adds `grid` per company (last 45 days of collected posts + Publish deliveries, bounded query).
- Tests: tests/network-grid.test.mts 11/11, attainment 10, published 9, our-work-adjust 5; tsc ✅; next build ✅ (link check included).
- ✅ Seen live 2026-12-10 on /dashboard (signed in): two lines per company, four colours, weekdays only.
- ❌ Olivier to confirm: from Dec 1 several companies (PhiTech, WALLIX, Amphasys Bioprocessing...) are red on LinkedIn on days where a post WAS collected, because no Publish delivery matches it (Publish-only rule). Either the rule is what he wants in this grid, or those deliveries are missing in ScheduledPost.
- The other dashboard sections (objective %, squares per company): Publish-only since v0.14.0.

## v0.11.0 (2026-12-09) — dashboard, activity and compliance use Publish-only — MERGED and DEPLOYED ✅ (PR #12, live /api/ping version 0.11.0 build 81)
- Olivier 2026-12-09 ("Attainment too"): the dashboard must follow the same rule as the reports.
- ✅ From 2026-12-01, for CAMPAIGN/INTERNAL companies: Dashboard + Summary totals, windows (week/month/year/all time), per-network split, daily/monthly charts, Posts (30d), last post and the Companies "activity" figures (`/api/clients/activity`) count Publish posts only (`src/lib/our-work-adjust.ts`, matching = `published.ts`). Months before December keep every collected post.
- ✅ New list "Posted by the company (not our work)" on the Dashboard/Summary (last 40, all companies in view) and on each company's Posts tab; excluded from every total, grade and chart. APIs: `/api/clients/[id]/posts` and `/compliance` return `companyPosts` apart.
- ✅ Per-company compliance (`/api/clients/[id]/compliance`: days with posts, %) and the DailyCompliance engine (`compliance/engine.ts`, so a later sync cannot overwrite Social's recompute with the old rule) use Publish-only from Dec 1. A Publish delivery not collected yet still counts.
- Tests: tests/our-work-adjust.test.mts (5: Dec Publish counts; Dec non-Publish out of totals and in the company list; uncollected delivery; November unchanged; mixed) + published 9, attainment 10, weekly 6 all pass; tsc ✅; next build ✅.
- ❌ Not covered by a test: the SQL/aggregate wiring in dashboard-content (needs a database); not seen live on a real December company yet.
- ❌ `/api/campaigns/attainment` here reads DailyCompliance as before; the numbers change once Social v4.96.0 recomputes Dec 1-9 (workflow `recompute-publish-only`).

## v0.10.0 (2026-12-08) — MERGED and DEPLOYED 2026-12-09 ✅ (PR #11, live /api/ping version 0.10.0 build 80)
- ✅ 2026-12-09 checks: tsc ✅, next build ✅, tests published 9/9, weekly 6/6, attainment 10/10 (remote-collect tests need a DB, same as main). Added: December month with zero Publish posts shows 'No posts published through Publish' (no error); test that months before Dec 2026 are unchanged.
- ❌ Dry runs (POST /api/report/weekly|monthly ?dry=1) not called: need CRON_SECRET/REPORT_CRON_KEY or an admin session. Next client report using the rule: December monthly, Cloudflare cron '0 12 1 * *' = 2027-01-01 (monthly, clients); weekly internal mail Monday 2026-12-14 12:30 UTC.
## v0.10.0 details (2026-12-08) — our work = posts published through Publish
- Olivier 2026-12-08: "we should only consider the content we create from Publish; content created by the company is not part of our job."
- ✅ From 2026-12-01 (PUBLISH_ONLY_FROM in src/lib/published.ts) a CAMPAIGN or INTERNAL company's posts count as OUR work only when they match a Publish delivery (ScheduledPost POSTED, ET day, matched to the collected post by LinkedIn activity id / X status id; a delivery not collected yet still counts). Same rules as Social's GET /api/report/promote?resource=published. Earlier days keep the old rule. Competitors, prospects, clients and other companies are only observed and unchanged.
- ✅ Weekly report (internal, social@): posts, objective %, week grade, silent/behind, best posts and vs-last-week use Publish posts only; new section "Posted by the company (not our work)" in the e-mail and PDF, outside totals and grades.
- ✅ Monthly reports (category + each campaign company's own report, THESE GO TO CLIENTS): same rule in the data layer (posts, engagement, posting days, objective %). CompanyMonth.byCompany keeps the company's own posts apart; deliberately NOT rendered in the client e-mails (positives-only rule). Held in an open PR for Olivier's OK because what clients receive changes.
- Source: the Social feed returns totals and the top 10 posts only, not enough to list a month, so the same ScheduledPost rows are read from the shared database. Optional cross-check against the feed: set PROMOTE_API_KEY (and SOCIAL_API_URL, default https://social.gershon.ai) in the Pages project; crossCheckAgainstFeed() in src/lib/published.ts. No new secret is needed for the reports to work.
- Tests 2026-12-08: published 7/7, weekly-report 6/6, attainment 10/10, tsc ✅. Not run: next build locally, a live weekly send.
- ❌ DailyCompliance / /api/campaigns/attainment and /api/campaigns/monthly (posting-objective attainment) are still computed by Social's pipeline from every collected post: needs the same rule in Social's compliance job. Not touched here.
- ❌ Dashboard and company pages still list every collected post (observation); only the reports changed.
- ❌ Live check after deploy: weekly dry run for the week of Dec 7 (POST /api/report/weekly dry) and compare posts with Publish.

## v0.9.2 (nightly 2026-11-27) — GC sender on internal mail
- ✅ Internal-only e-mails (all To/Cc Gershon) sent as "Social GershonCRM" / "Social.gershon.ai" now show "GC Social" (address kept); client mail unchanged. sender.ts internalSender() via mail-bcc.ts withAuditBcc() (port of social v4.80.1).
- tests/internal-sender.test.mts ✅, attainment 10/10, weekly-report 5/5, related-people 2/2, linkedin-page ✅, tsc ✅.

## v0.9.1 (weekly report redesign, PR #5 rebuilt 2026-11-25)
- Olivier 2026-11-23: weekly report design not good enough; each content item → see on social.gershon.ai / original source / suggested action; links must open the exact place; grade the week and the competition.
- ✅ New e-mail (src/lib/reports/weekly-email.ts): Week grade + Competition grade hero, campaigns graded A–F, needs-attention cards, best posts and top rival posts each with View in Social (social.gershon.ai/clients/<id>?post=<postId> — Social v4.83.0 scrolls to that row), Original post, Suggested action + "Do it in Publish". Grades in src/lib/reports/weekly-grade.ts. Rivals = Competitor Watch links (OrgSetting competitors:<campaignId>).
- ✅ Wrong week fixed: Cloudflare cron "* * 1" = SUNDAY, so the 11-22 send covered Nov 9–15. Cron now "30 12 * * MON"; weekWindow ends on the last Sunday ≤ today.
- tests/weekly-report.test.mts 5/5, attainment 10/10, tsc ✅.

## v0.9.0 (extension 0.4.0)
- v0.9.0 Related people: company page section "Related people" — add a person (name, role, LinkedIn /in/ link, optional X); their own posts are collected with the company. Person = Client row of category COMPANY (outside product scope, so never listed as a company here) + link in OrgSetting `related-people:<companyId>`; no schema change. API /api/clients/[id]/people (GET/POST/DELETE); /api/extension/clients also returns people (category PERSON); ingest accepts their connections; extension 0.4.0 opens /in/<vanity>/recent-activity/all/. Social's collector already reads /in/ profiles of ACTIVE COMPANY rows ✅
- Checks 2026-11-23: tsc ✅; next build ✅; tests related-people 2/2 ✅, linkedin-page ✅, attainment ✅
- Related people not yet in monthly/weekly reports ❌

## Previous — v0.8.2
- v0.8.2 brand red #FE1B04 (dark #d11200, tint #fff5f5) in UI, tailwind tokens and all e-mail/PDF renderers — PR #3 merged 2026-11-14 ✅
- Version in package.json + src/lib/product.ts ✅
- Checks 2026-11-14: tsc ✅; tests/attainment 10/10 ✅; tests/remote-collect + remote-collect-e2e fail without a database (same on main) — not a regression
- Not run: next build locally (runs in the deploy workflow)

## Open ❌
- remote-collect tests need a test database to run in CI ❌
