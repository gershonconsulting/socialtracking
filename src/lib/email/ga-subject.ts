// Gershon.AI email subject standard (Olivier, 2026-12-01; applied to Social Tracking 2026-12-02, v0.9.4):
//   TOOL by Gershon.AI - CLIENT - What the email is about - Major elements
// Parts joined by " - ", Major elements by " · ". CLIENT = company, never a person ("All clients" /
// "Gershon Consulting"). Prefixes (codes, "to review", TEST) go to the email footer.
// Port of ga-subject.js (gershonconsulting/radar supabase/functions/_shared).

const clean = (s: unknown) => String(s ?? "").replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim();

/** TOOL by Gershon.AI - CLIENT - What - el1 · el2 */
export function gaSubject(tool: string, client: string | null | undefined, what: string, elements: string | Array<string | null | undefined | false> = []): string {
  const els = (Array.isArray(elements) ? elements : [elements]).filter((x) => x !== false && x != null).map(clean).filter(Boolean).join(" · ");
  return [`${clean(tool)} by Gershon.AI`, clean(client) || "Gershon Consulting", clean(what), els].filter(Boolean).join(" - ");
}

const escText = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] as string);

/** Small grey footer line that carries what used to be a subject prefix. */
export function subjectFooterHtml(text: string): string {
  return `<div style="margin-top:18px;padding-top:8px;border-top:1px solid #e5e7eb;font-size:11px;color:#6b7280;font-family:Arial,Helvetica,sans-serif;">${escText(text)}</div>`;
}

/** Insert a footer line just before </body> (or append). */
export function withSubjectFooter(html: string, text: string): string {
  const f = subjectFooterHtml(text);
  return /<\/body>/i.test(html) ? html.replace(/<\/body>/i, `${f}</body>`) : html + f;
}
