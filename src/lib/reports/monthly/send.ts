/**
 * Monthly report — build and deliver.
 *
 *   • one report per client category (Campaigns, Clients, Partners, …) → GC report inbox
 *     (Campaigns also → sales@, the audience of the older campaign report)
 *   • one report per CAMPAIGN company → report@ ONLY, as a draft for the team to review.
 *     2026-12-01: the app NEVER e-mails a client — the Gershon team sends client reports.
 *
 * Each email carries the full report in the body AND the same one-page PDF as
 * an attachment (the Linalysis pattern). Idempotent PER ITEM in
 * settings.monthly_report_sent, so a retry only sends what is still missing
 * and nobody ever gets the same month twice.
 */
import prisma from "@/lib/db";
import { categoryModel, companyModel, type CategoryModel, type CompanyModel, type CompanyMonth, type MonthWindow } from "./model";
import { monthlyCategorySubject, monthlyCompanySubject, monthlyCompetitionSubject } from "./subjects";
import { withSubjectFooter } from "@/lib/email/ga-subject";
import { loadCategories, loadCompanyExtras, monthWindow, primaryOrgId } from "./data";
import { competitionHtml, competitionModel, competitionPdf, type CompetitionModel } from "./competition";
import { withAuditBcc } from "@/lib/mail-bcc";
import { categoryView, companyView, onePageHtml, onePagePdf } from "./onepage";
import { PRODUCT_NAME, PRODUCT_VERSION } from "@/lib/product";

export const MONTHLY_SENT_KEY = "monthly_report_sent";
const REPORT_INBOX = "report@gershonconsulting.com";
const SALES_INBOX = "sales@gershonconsulting.com";
// Sender naming rule: Gershon-internal reports carry the "GC" prefix; the
// client-facing one keeps the product name. gershon.ai is the only verified domain.
const FROM_INTERNAL = `GC ${PRODUCT_NAME} <reports@gershon.ai>`;
// No client sender: the app never e-mails clients (2026-12-01).

export function buildLabel(): string {
  const sha = (process.env.NEXT_PUBLIC_APP_VERSION || "").slice(0, 7);
  return [`${PRODUCT_NAME} v${PRODUCT_VERSION}`, sha].filter(Boolean).join(" · ");
}

type Sent = Record<string, Record<string, string>>;
async function readSent(): Promise<Sent> {
  const row = await prisma.setting.findUnique({ where: { key: MONTHLY_SENT_KEY } });
  try { const v = JSON.parse(row?.value || "{}"); return v && typeof v === "object" ? v : {}; } catch { return {}; }
}
async function markSent(month: string, item: string, note: string) {
  const s = await readSent();
  s[month] = s[month] || {};
  s[month][item] = `${new Date().toISOString()} ${note}`;
  const keys = Object.keys(s).sort();
  while (keys.length > 13) delete s[keys.shift() as string];
  const value = JSON.stringify(s);
  await prisma.setting.upsert({ where: { key: MONTHLY_SENT_KEY }, update: { value }, create: { key: MONTHLY_SENT_KEY, value } });
}

async function resend(msg: { from: string; to: string[]; bcc?: string[]; subject: string; html: string; filename: string; pdf: string }) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return { ok: false, error: "RESEND_API_KEY not set" };
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify(withAuditBcc({
        from: msg.from, to: msg.to, bcc: msg.bcc?.length ? msg.bcc : undefined, subject: msg.subject, html: msg.html,
        attachments: [{ filename: msg.filename, content: msg.pdf }],
      })),
    });
    const body = await r.text().catch(() => "");
    return r.ok ? { ok: true, id: (body.match(/"id"\s*:\s*"([^"]+)"/) || [])[1] } : { ok: false, status: r.status, error: body.slice(0, 300) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export interface MonthlyBuild {
  win: MonthWindow;
  categories: Array<CategoryModel | CompetitionModel>;
  companies: Array<{ model: CompanyModel; recipients: string[]; month: CompanyMonth }>;
  /** v0.7.0: each category's companies (for the posting calendar) */
  monthsByCategory: Record<string, CompanyMonth[]>;
}

/** Build every model for a month (no sending). */
export async function buildMonthly(month?: string | null): Promise<MonthlyBuild> {
  const win = monthWindow(month);
  const orgId = await primaryOrgId();
  // Social Tracking covers CAMPAIGN and INTERNAL companies only (Olivier, 2026-10-26).
  // v0.8.0 (Olivier, 2026-10-29): "No need for internal, just the clients" — monthly reports
  // cover CAMPAIGN clients only: each client's one-pager + the Campaigns summary for the team.
  const cats = (await loadCategories(win, orgId)).filter((c) => c.key === "CAMPAIGN");
  const companies: MonthlyBuild["companies"] = [];
  for (const cat of cats.filter((c) => c.perCompany)) {
    for (const c of cat.companies) {
      if (!(c.li + c.x)) continue;
      const extras = await loadCompanyExtras(win, orgId, c);
      const model = companyModel(win, c, extras);
      if (model) companies.push({ model, recipients: extras.recipients, month: c });
    }
    cat.delivered = companies.filter((x) => x.recipients.length && cat.companies.some((c) => c.id === x.model.id)).map((x) => x.model.name);
  }
  // Competition gets its own learning report; every other category the standard one.
  const categories = cats
    .map((c) => (c.key === "COMPETITION" ? competitionModel(win, c) : categoryModel(win, c)))
    .filter((m): m is CategoryModel | CompetitionModel => !!m);
  const monthsByCategory = Object.fromEntries(cats.map((c) => [c.key, c.companies]));
  return { win, categories, companies, monthsByCategory };
}

export function renderCategory(b: MonthlyBuild, m: CategoryModel | CompetitionModel) {
  const build = buildLabel();
  if (m.kind === "competition") {
    return { subject: monthlyCompetitionSubject(b.win, m), html: competitionHtml(b.win, m, build), pdf: competitionPdf(b.win, m, build), filename: `social-${b.win.key}-competition.pdf` };
  }
  // v0.7.0: the one-pager design (lib/reports/monthly/onepage.ts).
  const subject = monthlyCategorySubject(b.win, m);
  const v = categoryView(b.win, m, b.monthsByCategory[m.key] || [], build);
  return { subject, html: onePageHtml(v, subject, "PDF attached."), pdf: onePagePdf(v), filename: `social-tracking-${b.win.key}-${slug(m.label)}.pdf` };
}
export function renderCompany(b: MonthlyBuild, m: CompanyModel, to: string) {
  const build = buildLabel();
  void to; // the client design has no "prepared for" line
  const subject = monthlyCompanySubject(b.win, m);
  void build;
  const month = b.companies.find((x) => x.model.id === m.id)?.month ?? null;
  const v = companyView(b.win, m, month);
  return { subject, html: onePageHtml(v, subject, "The full one-page report is attached as a PDF."), pdf: onePagePdf(v), filename: `Gershon-${slug(m.name)}-${b.win.key}.pdf` };
}

export interface MonthlyRunResult {
  month: string;
  results: Array<{ item: string; to?: string[]; ok?: boolean; skipped?: string; error?: string; id?: string }>;
}

export async function runMonthlyReports(opts: { month?: string | null; force?: boolean; dry?: boolean } = {}): Promise<MonthlyRunResult> {
  const b = await buildMonthly(opts.month);
  const sent = opts.force ? {} : (await readSent())[b.win.key] || {};
  const out: MonthlyRunResult = { month: b.win.key, results: [] };

  // 1. Each campaign company's own report — as a DRAFT FOR THE TEAM ONLY.
  //    2026-12-01 Olivier: "We are the ones sending all reports to clients. Not the app."
  //    The app NEVER e-mails a client. Each client report goes to report@ only, with the
  //    intended client recipients in the footer, so the team reviews it and sends it.
  for (const c of b.companies) {
    const item = `co:${c.model.id}`;
    if (sent[item]) { out.results.push({ item: c.model.name, skipped: `already sent ${sent[item]}` }); continue; }
    const r = renderCompany(b, c.model, c.recipients.join(", "));
    const to = [REPORT_INBOX];
    const forWho = c.recipients.length ? c.recipients.join(", ") : "no client email on file";
    // v0.9.4 Gershon.AI standard: the old "[TO REVIEW — not sent to client]" subject prefix moves to the footer.
    const subject = r.subject;
    const html = withSubjectFooter(r.html, `Held, not sent to client · to review, then send to: ${forWho}`);
    if (opts.dry) { out.results.push({ item: c.model.name, to, ok: true, skipped: "dry run" }); continue; }
    const s = await resend({ from: FROM_INTERNAL, to, subject, html, filename: r.filename, pdf: r.pdf.base64() });
    out.results.push({ item: c.model.name, to, ...s });
    if (s.ok) await markSent(b.win.key, item, `review draft → ${REPORT_INBOX}`);
    await pause(700);
  }

  // 2. One report per category.
  for (const m of b.categories) {
    const item = `cat:${m.key}`;
    if (sent[item]) { out.results.push({ item: m.label, skipped: `already sent ${sent[item]}` }); continue; }
    const to = m.key === "CAMPAIGN" ? [REPORT_INBOX, SALES_INBOX] : [REPORT_INBOX];
    const r = renderCategory(b, m);
    if (opts.dry) { out.results.push({ item: m.label, to, ok: true, skipped: "dry run" }); continue; }
    const s = await resend({ from: FROM_INTERNAL, to, subject: r.subject, html: r.html, filename: r.filename, pdf: r.pdf.base64() });
    out.results.push({ item: m.label, to, ...s });
    if (s.ok) await markSent(b.win.key, item, to.join(","));
    await pause(700);
  }
  return out;
}
