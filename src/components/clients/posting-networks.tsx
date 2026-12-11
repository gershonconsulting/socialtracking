"use client";

/**
 * "Networks we post on" (v0.13.0) — which of LinkedIn / X Gershon publishes on for this
 * company, with what Publish did on each in the last 90 days. A network that is switched
 * off is not shown in the dashboard's "Who posted when".
 */

import { useCallback, useEffect, useState } from "react";
import { Building2, Loader2, UserRound } from "lucide-react";

type Net = "LINKEDIN" | "TWITTER";
type Facts = { delivered: number; upcoming: number; lastDelivered: string | null };
type Data = {
  served: Net[]; source: "set" | "auto"; auto: Net[]; pageKind: "company" | "personal";
  publish: Record<Net, Facts>; accounts: Array<{ platform: string; url: string | null; enabled: boolean }>;
};
const LABEL: Record<Net, string> = { LINKEDIN: "LinkedIn", TWITTER: "X (Twitter)" };
const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : null);

export function PostingNetworks({ clientId }: { clientId: string }) {
  const [d, setD] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const j = await (await fetch(`/api/clients/${clientId}/networks`)).json();
      if (!j.success) throw new Error(j.error || "Could not load");
      setD(j.data); setError("");
    } catch (e) { setError(e instanceof Error ? e.message : "Could not load"); }
  }, [clientId]);
  useEffect(() => { load(); }, [load]);

  async function save(networks: Net[] | null) {
    setSaving(true); setError("");
    try {
      const j = await (await fetch(`/api/clients/${clientId}/networks`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ networks }) })).json();
      if (!j.success) throw new Error(j.error || "Could not save");
      setD(j.data);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not save"); }
    setSaving(false);
  }

  if (!d) return error ? <div className="gx-card px-5 py-3 text-xs text-red-700">{error}</div> : null;
  const toggle = (n: Net) => {
    const next = d.served.includes(n) ? d.served.filter((x) => x !== n) : [...d.served, n];
    if (!next.length) { setError("Keep at least one network."); return; }
    save(next);
  };
  const Kind = d.pageKind === "personal" ? UserRound : Building2;
  return (
    <section className="gx-card px-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[15px] font-semibold text-gray-900 flex items-center gap-2">
            Networks we post on
            <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-700"><Kind className="w-3 h-3" />{d.pageKind === "personal" ? "Personal page" : "Company page"}</span>
          </h2>
          <p className="text-xs text-gray-500 mt-0.5">A network switched off is not shown in the dashboard&apos;s &ldquo;Who posted when&rdquo;.</p>
        </div>
        <div className="flex items-center gap-2 text-xs text-gray-500">
          {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          {d.source === "auto" ? <span>Automatic, from Publish and collected posts</span> : <button type="button" onClick={() => save(null)} className="underline hover:text-gray-800">Back to automatic</button>}
        </div>
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {(["LINKEDIN", "TWITTER"] as Net[]).map((n) => {
          const on = d.served.includes(n);
          const p = d.publish[n];
          const acct = d.accounts.find((a) => a.platform === n && a.url);
          return (
            <label key={n} className={"flex items-start gap-3 rounded-lg border px-3 py-2.5 cursor-pointer " + (on ? "border-gray-300 bg-white" : "border-gray-200 bg-gray-50")}>
              <input type="checkbox" className="mt-0.5" checked={on} disabled={saving} onChange={() => toggle(n)} />
              <span className="min-w-0">
                <span className="block text-[13px] font-medium text-gray-900">{LABEL[n]}{on ? "" : " — not shown"}</span>
                <span className="block text-xs text-gray-600">
                  Publish, last 90 days: {p.delivered} delivered{p.lastDelivered ? ` (last ${day(p.lastDelivered)})` : ""} · {p.upcoming} scheduled
                </span>
                <span className="block text-xs text-gray-500 truncate">{acct ? acct.url : "No account tracked"}</span>
              </span>
            </label>
          );
        })}
      </div>
      {error && <p className="mt-2 text-xs text-red-700">{error}</p>}
    </section>
  );
}
