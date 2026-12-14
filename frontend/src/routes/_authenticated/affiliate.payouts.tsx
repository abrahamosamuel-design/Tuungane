import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Check, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { apiClient } from "@/lib/api";
import { useAuth } from "@/hooks/use-auth";
import { EmptyCard, GroupList, SkeletonBlock } from "@/components/tg";
import { AffHeader, AffTabs, fmt, useAffSummary } from "@/components/affiliate/shared";

export const Route = createFileRoute("/_authenticated/affiliate/payouts")({
  staticData: { hideHeaderOnMobile: true },
  head: () => ({ meta: [{ title: "Promote & Earn payouts — Tuungane" }] }),
  component: PayoutsPage,
});

type Payout = { id: string; amount_ugx: number; method: "mtn" | "airtel" | "bank"; account: string; status: "processing" | "paid" | "rejected"; created_at: string; admin_note: string | null };
type PayoutData = { payouts: Payout[]; available: number; pending: number; earned_total: number; min_withdrawal: number };

const METHODS = [
  { id: "mtn", label: "MTN MoMo", abbr: "MTN", logo: "#FFCB05", fg: "#000", acct: "MTN number", ph: "07XX XXX XXX" },
  { id: "airtel", label: "Airtel Money", abbr: "AM", logo: "#E40000", fg: "#fff", acct: "Airtel number", ph: "07XX XXX XXX" },
  { id: "bank", label: "Bank", abbr: "BK", logo: "#0B1F3A", fg: "#fff", acct: "Bank account number", ph: "Account number" },
] as const;
const STATUS = {
  processing: { label: "Processing", bg: "#FFF4D6", fg: "#854D0E" },
  paid: { label: "Paid", bg: "#EAF6EE", fg: "#166534" },
  rejected: { label: "Rejected", bg: "#FDECEC", fg: "#B42318" },
};

function PayoutsPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const { data: summary } = useAffSummary();
  const key = ["affiliate-payouts", user?.id];
  const { data, isLoading, error } = useQuery({
    queryKey: key,
    queryFn: async () => (await apiClient<{ data: PayoutData }>("/affiliate/payouts")).data,
    enabled: !!user,
  });

  const [method, setMethod] = useState<(typeof METHODS)[number]["id"]>("mtn");
  const [account, setAccount] = useState("");
  const [amount, setAmount] = useState("");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<{ amount: number; method: string } | null>(null);

  const min = data?.min_withdrawal ?? 20000;
  const avail = data?.available ?? 0;
  const m = METHODS.find((x) => x.id === method)!;
  const amt = Number(amount.replace(/[^0-9]/g, "")) || 0;
  const err = amt < min ? `Enter at least UGX ${fmt(min)}.` : amt > avail ? "That’s more than your available balance." : !account.trim() ? "Add the account to send to." : "";

  const withdraw = async () => {
    if (err) { setTried(true); return; }
    setBusy(true);
    try {
      await apiClient.post("/affiliate/payouts", { amount: amt, method, account: account.trim() });
      setLast({ amount: amt, method: m.label });
      setAmount(""); setTried(false);
      qc.invalidateQueries({ queryKey: key });
      qc.invalidateQueries({ queryKey: ["affiliate-summary"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not request withdrawal");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-background pb-28">
      <div className="mx-auto max-w-2xl">
        <AffHeader />
        <div className="px-4 pt-0.5"><h1 className="tg-title">Promote &amp; Earn</h1></div>
        <AffTabs current="payouts" />

        {isLoading ? (
          <div className="p-4"><SkeletonBlock className="h-36" /></div>
        ) : error ? (
          <div className="p-4"><EmptyCard title="Payouts aren’t available yet" sub={error instanceof Error ? error.message : undefined} /></div>
        ) : (
          <>
            <div className="mx-4 mt-4 rounded-[20px] bg-navy p-4 text-white">
              <div className="text-[12px] font-semibold text-white/70">Available to withdraw</div>
              <div className="mt-0.5 text-[32px] font-bold tracking-tight">UGX {fmt(avail)}</div>
              <div className="mt-3.5 grid grid-cols-2 gap-2">
                <div className="rounded-xl bg-white/10 p-2.5">
                  <div className="text-[11px] text-white/70">Pending · views being checked</div>
                  <div className="mt-0.5 text-[16px] font-bold">UGX {fmt(data?.pending)}</div>
                </div>
                <div className="rounded-xl bg-white/10 p-2.5">
                  <div className="text-[11px] text-white/70">Total earned this month</div>
                  <div className="mt-0.5 text-[16px] font-bold">UGX {fmt(summary?.earned_month)}</div>
                </div>
              </div>
            </div>

            {last && (
              <div className="tg-card mx-4 mt-3.5 flex items-center gap-3 p-4 shadow-[inset_0_0_0_1.5px_#15803D]">
                <span className="grid h-10 w-10 place-items-center rounded-full bg-green text-white"><Check className="h-5 w-5" strokeWidth={2.5} /></span>
                <div className="flex-1">
                  <div className="text-[16px] font-bold text-navy">Withdrawal requested</div>
                  <div className="text-[14px] text-muted-foreground">UGX {fmt(last.amount)} to {last.method} · usually within 24 hours</div>
                </div>
              </div>
            )}

            <div className="px-4 pb-2 pt-5"><h2 className="tg-h2 text-[20px]">Withdraw</h2></div>
            <div className="tg-card mx-4 flex flex-col gap-3.5 p-3.5">
              <div>
                <div className="mb-2 text-[13px] font-semibold text-muted-foreground">Send to</div>
                <div className="grid grid-cols-3 gap-2">
                  {METHODS.map((x) => {
                    const sel = x.id === method;
                    return (
                      <button key={x.id} type="button" onClick={() => { setMethod(x.id); if (x.id === "bank" || method === "bank") setAccount(""); }}
                        aria-pressed={sel}
                        className={`flex h-14 flex-col items-center justify-center gap-[3px] rounded-xl ${sel ? "bg-[#FFF8F3] shadow-[0_0_0_1.5px_#E8590C]" : "bg-white shadow-[0_0_0_0.5px_rgba(60,60,67,0.2)]"}`}>
                        <span className="grid h-[22px] w-[22px] place-items-center rounded-md text-[9px] font-extrabold" style={{ background: x.logo, color: x.fg }}>{x.abbr}</span>
                        <span className="text-[12px] font-semibold">{x.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-semibold text-muted-foreground">{m.acct}</span>
                <input value={account} onChange={(e) => setAccount(e.target.value)} placeholder={m.ph}
                  inputMode={method === "bank" ? "text" : "tel"} className="tg-input-soft" autoComplete="off" />
              </label>
              <div>
                <label className="flex flex-col gap-1.5">
                  <span className="text-[13px] font-semibold text-muted-foreground">Amount</span>
                  <span className="flex h-[46px] items-center gap-2 rounded-xl bg-[rgba(118,118,128,0.1)] px-3">
                    <span className="text-[15px] font-semibold text-muted-foreground">UGX</span>
                    <input value={amount} onChange={(e) => { setAmount(e.target.value.replace(/[^0-9,]/g, "")); setTried(false); }}
                      inputMode="numeric" placeholder={fmt(min)} className="min-w-0 flex-1 bg-transparent text-[16px] outline-none" />
                  </span>
                </label>
                <div className="mt-2 flex gap-2">
                  {[min, 50000, avail].map((v, i) => (
                    <button key={i} type="button" onClick={() => { setAmount(fmt(v)); setTried(false); }}
                      className="h-8 rounded-full bg-white px-3 text-[13px] font-semibold text-navy shadow-[0_0_0_0.5px_rgba(60,60,67,0.2)]">
                      {i === 2 ? "All" : fmt(v)}
                    </button>
                  ))}
                </div>
              </div>
              {tried && err && <div className="text-[13px] font-semibold text-[#B42318]">{err}</div>}
              <button type="button" onClick={withdraw} disabled={busy} className={`tg-btn w-full ${err ? "opacity-45" : ""}`}>
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}Withdraw UGX {amt ? fmt(amt) : "0"}
              </button>
              <div className="text-center text-[13px] text-muted-foreground">Minimum withdrawal UGX {fmt(min)}</div>
            </div>

            <div className="px-4 pb-2 pt-[22px]"><h2 className="tg-h2 text-[20px]">Payout history</h2></div>
            {data && data.payouts.length > 0 ? (
              <GroupList className="mx-4">
                {data.payouts.map((p) => {
                  const mm = METHODS.find((x) => x.id === p.method)!;
                  const st = STATUS[p.status];
                  return (
                    <div key={p.id} className="tg-row">
                      <span className="grid h-9 w-9 place-items-center rounded-[10px] text-[11px] font-extrabold" style={{ background: mm.logo, color: mm.fg }}>{mm.abbr}</span>
                      <div className="min-w-0 flex-1">
                        <div className="text-[15px] font-semibold">UGX {fmt(p.amount_ugx)}</div>
                        <div className="text-[13px] text-muted-foreground">
                          {mm.label} · {new Date(p.created_at).toLocaleDateString("en-UG", { day: "numeric", month: "short" })}
                          {p.status === "rejected" && p.admin_note ? ` · ${p.admin_note}` : ""}
                        </div>
                      </div>
                      <span className="rounded-xl px-2.5 py-1 text-[12px] font-bold" style={{ background: st.bg, color: st.fg }}>{st.label}</span>
                    </div>
                  );
                })}
              </GroupList>
            ) : (
              <div className="mx-4"><EmptyCard title="No withdrawals yet" sub="Your payout history will show up here." /></div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
