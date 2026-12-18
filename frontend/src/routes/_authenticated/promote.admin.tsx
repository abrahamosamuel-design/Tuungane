import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { apiClient } from "@/lib/api";
import { useAuth } from "@/hooks/use-auth";
import { BackBar, EmptyCard, SkeletonBlock } from "@/components/tg";
import { ago, fmtCr, peKeys, ugx } from "@/lib/promote";

export const Route = createFileRoute("/_authenticated/promote/admin")({
  staticData: { hideHeaderOnMobile: true, hideBottomNavOnMobile: true },
  head: () => ({ meta: [{ title: "Promote & Earn admin — Tuungane" }] }),
  component: AdminPage,
});

type Settings = { enquiry_rewards: boolean; customer_bonuses: boolean; auto_fraud: boolean; nationwide: boolean; pilot_area: string };
type Overview = {
  settings: Settings;
  totals: { held_credits: number; approval_rate: number | null; owed_credits: number; fraud_rate: number | null };
  queue: { id: string; kind: string; credits: number; reason: string; reason_label: string; provider_report: string | null; created_at: string; promoter: string; provider: string; customer: string; campaign: string }[];
  campaigns_awaiting_payment: { id: string; title: string; budget_ugx: number; area: string; created_at: string; owner: string; payment_reference: string }[];
  withdrawals: { id: string; credits: number; ugx: number; method: string; account: string; created_at: string; user: string }[];
};

const KIND_CLS: Record<string, string> = {
  provider_report: "bg-[#EEF2F8] text-navy", new_account: "bg-[#FFF7E6] text-[#92400E]", pair_pattern: "bg-[#FFF7E6] text-[#92400E]", burst: "bg-[#FDECEC] text-[#B91C1C]",
};
const WHY: Record<string, string> = {
  new_account: "Customer’s account was created less than a day before enquiring",
  burst: "Promoter got 5+ enquiries within 30 minutes",
  pair_pattern: "Promoter and provider have been sending each other rewards",
};

function AdminPage() {
  const { isAdmin, roles } = useAuth();
  const allowed = isAdmin || roles.includes("finance_admin" as never);
  const qc = useQueryClient();
  const [tab, setTab] = useState<"queue" | "campaigns" | "payouts">("queue");
  const [busy, setBusy] = useState<string | null>(null);
  const { data, isLoading } = useQuery({
    queryKey: peKeys.admin(),
    queryFn: async () => (await apiClient<{ data: Overview }>("/promote/admin/overview")).data,
    enabled: allowed,
  });
  const refresh = () => qc.invalidateQueries({ queryKey: peKeys.admin() });
  const run = async (key: string, fn: () => Promise<unknown>, ok: string) => {
    setBusy(key);
    try { await fn(); toast.success(ok); refresh(); } catch (e) { toast.error(e instanceof Error ? e.message : "Something went wrong"); } finally { setBusy(null); }
  };

  if (!allowed) return <div className="mx-auto max-w-2xl p-4"><EmptyCard title="Admins only" sub="You need an admin role to see this page." /></div>;
  if (isLoading || !data) return <div className="mx-auto max-w-5xl p-6"><SkeletonBlock className="h-[400px]" /></div>;

  const pct = (v: number | null) => (v == null ? "—" : `${Math.round(v * 1000) / 10}%`);
  const toggle = (k: keyof Settings, v: boolean) => run(`s-${k}`, () => apiClient.patch("/promote/admin/settings", { [k]: v }), "Saved");
  const chip = (on: boolean) => `flex h-9 items-center rounded-full px-3.5 text-[14px] font-semibold ${on ? "bg-navy text-white" : "bg-white shadow-[0_0_0_0.5px_rgba(60,60,67,0.18)]"}`;
  const kpi = (l: string, v: string, s: string, cls = "text-navy") => (
    <div className="rounded-[14px] bg-white p-4"><div className="text-[13px] font-semibold text-muted-foreground">{l}</div><div className={`mt-1 text-[26px] font-bold ${cls}`}>{v}</div><div className="text-[13px] text-muted-foreground">{s}</div></div>
  );
  const sw = (k: keyof Settings, label: string, phase: string) => {
    const on = !!data.settings[k];
    return (
      <button type="button" role="switch" aria-checked={on} disabled={busy === `s-${k}`} onClick={() => toggle(k, !on)} className="flex items-center gap-2.5 rounded-xl bg-[#F7F7FA] p-3 text-left">
        <span className="flex-1"><span className="block text-[14px] font-semibold">{label}</span><span className="block text-[12px] text-muted-foreground">{phase}</span></span>
        <span className={`relative h-[26px] w-11 shrink-0 rounded-full transition-colors ${on ? "bg-[#15803D]" : "bg-[#D1D5DB]"}`}><span className={`absolute top-0.5 h-[22px] w-[22px] rounded-full bg-white shadow transition-all ${on ? "left-5" : "left-0.5"}`} /></span>
      </button>
    );
  };
  const btn = "h-8 rounded-lg px-3 text-[13px] font-semibold disabled:opacity-50";

  return (
    <div className="min-h-screen bg-background pb-12">
      <div className="mx-auto max-w-5xl">
        <BackBar to="/promote" label="Promote & Earn" />
        <div className="flex flex-wrap items-end justify-between gap-3 px-4 pt-0.5 md:px-6">
          <div><h1 className="tg-title">Promote &amp; Earn admin</h1><p className="mt-1 text-[15px] text-muted-foreground">Rewards held for review, campaigns to activate and payouts</p></div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={chip(tab === "queue")} onClick={() => setTab("queue")}>Review ({data.queue.length})</button>
            <button type="button" className={chip(tab === "campaigns")} onClick={() => setTab("campaigns")}>Payments ({data.campaigns_awaiting_payment.length})</button>
            <button type="button" className={chip(tab === "payouts")} onClick={() => setTab("payouts")}>Payouts ({data.withdrawals.length})</button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 px-4 pt-5 md:grid-cols-4 md:px-6">
          {kpi("Held credits", fmtCr(data.totals.held_credits), `${ugx(Math.round(data.totals.held_credits * 1000))} waiting`)}
          {kpi("Approval rate", pct(data.totals.approval_rate), "Last 30 days", "text-[#15803D]")}
          {kpi("Owed to promoters", fmtCr(data.totals.owed_credits), "Approved, not yet withdrawn")}
          {kpi("Fraud rate", pct(data.totals.fraud_rate), "Rejected for rule breaks, 30 days", "text-[#B45309]")}
        </div>

        <div className="mx-4 mt-5 overflow-hidden rounded-2xl bg-white md:mx-6">
          {tab === "queue" ? (data.queue.length ? data.queue.map((r, i) => (
            <div key={r.id} className={`grid grid-cols-1 gap-2 px-4 py-3 md:grid-cols-[140px_1fr_1.6fr_70px_190px] md:items-center md:gap-3 ${i ? "border-t-[0.5px] border-[rgba(60,60,67,0.14)]" : ""}`}>
              <span className={`justify-self-start rounded-xl px-2.5 py-1 text-[12px] font-bold ${KIND_CLS[r.reason] || "bg-[#EEF2F8] text-navy"}`}>{r.reason_label}</span>
              <span className="text-[14px]"><b>{r.promoter}</b> · {r.kind === "customer" ? "Customer bonus" : "Enquiry"} · {r.campaign}<span className="block text-[12px] text-muted-foreground">Customer {r.customer} · provider {r.provider} · {ago(r.created_at)}</span></span>
              <span className="text-[13px] text-muted-foreground">{r.provider_report ? `Provider: “${r.provider_report}”` : WHY[r.reason] || ""}</span>
              <span className="text-[14px] font-bold">{fmtCr(r.credits)} cr</span>
              <span className="flex gap-1.5 md:justify-end">
                <button type="button" disabled={!!busy} className={`${btn} bg-[#EAF6EE] text-[#166534]`} onClick={() => run(r.id, () => apiClient.post(`/promote/admin/rewards/${r.id}`, { approve: true }), "Approved")}>Approve</button>
                <button type="button" disabled={!!busy} className={`${btn} bg-[#FDECEC] text-[#B91C1C]`} onClick={() => run(r.id, () => apiClient.post(`/promote/admin/rewards/${r.id}`, { approve: false, reason: r.reason === "provider_report" ? "provider_report" : "admin" }), "Rejected")}>Reject</button>
              </span>
            </div>
          )) : <div className="p-8 text-center text-[15px] text-muted-foreground">Nothing waiting for review</div>) : null}

          {tab === "campaigns" ? (data.campaigns_awaiting_payment.length ? data.campaigns_awaiting_payment.map((c, i) => (
            <div key={c.id} className={`flex flex-wrap items-center gap-3 px-4 py-3 ${i ? "border-t-[0.5px] border-[rgba(60,60,67,0.14)]" : ""}`}>
              <span className="min-w-[200px] flex-1 text-[14px]"><b>{c.title}</b> · {c.owner}<span className="block text-[12px] text-muted-foreground">{c.area} · requested {ago(c.created_at)}</span></span>
              <span className="text-[14px] font-bold">{ugx(c.budget_ugx)}</span>
              <span className="rounded-lg bg-[#F2F2F7] px-2.5 py-1 text-[13px] font-bold tracking-wider">{c.payment_reference}</span>
              <span className="flex gap-1.5">
                <button type="button" disabled={!!busy} className={`${btn} bg-[#15803D] text-white`} onClick={() => run(c.id, () => apiClient.post(`/promote/admin/campaigns/${c.id}`, { action: "activate", payment_ref: c.payment_reference }), "Campaign is live")}>Payment received · go live</button>
                <button type="button" disabled={!!busy} className={`${btn} bg-[#FDECEC] text-[#B91C1C]`} onClick={() => run(c.id, () => apiClient.post(`/promote/admin/campaigns/${c.id}`, { action: "reject" }), "Cancelled")}>Cancel</button>
              </span>
            </div>
          )) : <div className="p-8 text-center text-[15px] text-muted-foreground">No campaigns waiting for payment</div>) : null}

          {tab === "payouts" ? (data.withdrawals.length ? data.withdrawals.map((w, i) => (
            <div key={w.id} className={`flex flex-wrap items-center gap-3 px-4 py-3 ${i ? "border-t-[0.5px] border-[rgba(60,60,67,0.14)]" : ""}`}>
              <span className="min-w-[200px] flex-1 text-[14px]"><b>{w.user}</b><span className="block text-[12px] text-muted-foreground">{w.method === "mtn" ? "MTN MoMo" : "Airtel Money"} · {w.account} · {ago(w.created_at)}</span></span>
              <span className="text-[14px] font-bold">{ugx(w.ugx)}</span>
              <span className="flex gap-1.5">
                <button type="button" disabled={!!busy} className={`${btn} bg-[#15803D] text-white`} onClick={() => run(w.id, () => apiClient.post(`/promote/admin/withdrawals/${w.id}`, { status: "paid" }), "Marked as paid")}>Mark paid</button>
                <button type="button" disabled={!!busy} className={`${btn} bg-[#FDECEC] text-[#B91C1C]`} onClick={() => { const note = window.prompt("Why can’t this be paid? (shown to the promoter)") || ""; run(w.id, () => apiClient.post(`/promote/admin/withdrawals/${w.id}`, { status: "rejected", note }), "Rejected — credits returned"); }}>Reject</button>
              </span>
            </div>
          )) : <div className="p-8 text-center text-[15px] text-muted-foreground">No payouts to send</div>) : null}
        </div>

        <div className="mx-4 mt-5 rounded-2xl bg-white p-4 md:mx-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2"><span className="text-[17px] font-bold text-navy">Programme switches</span><span className="text-[13px] text-muted-foreground">Turn features on as the pilot proves them</span></div>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-4">
            {sw("enquiry_rewards", "Enquiry rewards", "Phase 1")}
            {sw("customer_bonuses", "Customer bonuses", "Phase 2")}
            {sw("auto_fraud", "Automatic fraud checks", "Phase 2")}
            {sw("nationwide", "All of Uganda", `Phase 3 · off = ${data.settings.pilot_area} only`)}
          </div>
        </div>
      </div>
    </div>
  );
}
