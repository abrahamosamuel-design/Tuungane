import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Check, Clock, Loader2, MessageCircle, ShoppingCart, Wallet, X, Zap } from "lucide-react";
import { toast } from "sonner";
import { apiClient } from "@/lib/api";
import { useAuth } from "@/hooks/use-auth";
import { BackBar, EmptyCard, SkeletonBlock } from "@/components/tg";
import { Sheet } from "@/components/promote/shared";
import { creditsUgx, fmtCr, fmtDay, peKeys, rejectReason, type PeHistory, type PeWallet } from "@/lib/promote";

export const Route = createFileRoute("/_authenticated/promote/wallet")({
  staticData: { hideHeaderOnMobile: true, hideBottomNavOnMobile: true },
  head: () => ({ meta: [{ title: "Wallet — Promote & Earn" }] }),
  component: WalletPage,
});

function row(h: PeHistory) {
  const pendingNote = h.status === "pending" ? `Pending · approves ${fmtDay(h.approve_after)}` : null;
  if (h.type === "withdrawal") {
    const t = h.status === "paid" ? { i: <Check className="h-[18px] w-[18px]" />, bg: "bg-[#EAF6EE] text-[#15803D]", s: "Paid" }
      : h.status === "rejected" ? { i: <X className="h-[18px] w-[18px]" />, bg: "bg-[#FDECEC] text-[#B91C1C]", s: "Not paid — credits returned" }
        : { i: <Wallet className="h-[18px] w-[18px]" />, bg: "bg-[#EEF2F8] text-navy", s: "Processing" };
    return { icon: t.i, bg: t.bg, sub: `${t.s} · ${fmtDay(h.at)}`, amt: h.status === "rejected" ? "0" : `−${fmtCr(Math.abs(h.credits))}`, amtCls: "text-navy" };
  }
  const Icon = h.type === "customer" ? ShoppingCart : MessageCircle;
  if (h.status === "rejected" || h.status === "reversed") {
    return { icon: <X className="h-[18px] w-[18px]" />, bg: "bg-[#FDECEC] text-[#B91C1C]", sub: `Not approved — ${rejectReason(h.reason)}`, amt: "0", amtCls: "text-[#B91C1C]" };
  }
  if (h.status === "approved") return { icon: <Icon className="h-[18px] w-[18px]" />, bg: "bg-[#EAF6EE] text-[#15803D]", sub: `Approved · ${fmtDay(h.at)}`, amt: `+${fmtCr(h.credits)}`, amtCls: "text-[#15803D]" };
  return { icon: <Icon className="h-[18px] w-[18px]" />, bg: "bg-[#FFF7E6] text-[#92400E]", sub: h.status === "flagged" ? "Being checked by Tuungane" : pendingNote || "Pending", amt: `+${fmtCr(h.credits)}`, amtCls: "text-[#92400E]" };
}

function WalletPage() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const { data: w, isLoading } = useQuery({
    queryKey: peKeys.wallet(user?.id),
    queryFn: async () => (await apiClient<{ data: PeWallet }>("/promote/wallet")).data,
    enabled: !!user,
  });
  const canWithdraw = !!w && w.available >= w.min_withdraw_credits;

  return (
    <div className="min-h-screen bg-background pb-10">
      <div className="mx-auto max-w-2xl">
        <BackBar to="/promote" label="Promote & Earn" />
        <div className="px-4 pt-0.5">
          <h1 className="tg-title">Wallet</h1>
          <p className="mt-1.5 text-[15px] text-muted-foreground">Your Promote &amp; Earn credits. 1 credit = UGX 1,000.</p>
        </div>

        {isLoading || !w ? <div className="px-4 pt-4"><SkeletonBlock className="h-[260px]" /></div> : (
          <>
            <div className="px-5 pb-1.5 pt-[18px] text-[13px] font-semibold tracking-[0.03em] text-muted-foreground">EARNED CREDITS · CAN BE WITHDRAWN</div>
            <div className="tg-card mx-4 p-4">
              <div className="text-[13px] font-semibold text-muted-foreground">Ready to withdraw</div>
              <div className="mt-0.5 flex flex-wrap items-baseline gap-1.5">
                <span className="text-[34px] font-bold tracking-[-0.02em] text-navy">{fmtCr(w.available)}</span>
                <span className="text-[17px] font-semibold text-navy">credits</span>
                <span className="ml-1 text-[15px] text-muted-foreground">= {creditsUgx(w.available)}</span>
              </div>
              <div className="mt-3.5 grid grid-cols-2 gap-2">
                <div className="rounded-xl bg-[#FFF7E6] px-3 py-2.5">
                  <div className="flex items-center gap-1 text-[12px] font-semibold text-[#92400E]"><Clock className="h-3.5 w-3.5" />Pending</div>
                  <div className="mt-0.5 text-[18px] font-bold text-navy">{fmtCr(w.pending)} credits</div>
                  <div className="text-[11px] text-muted-foreground">Approved within {w.approve_hours} hours</div>
                </div>
                <div className="rounded-xl bg-[#EEF2F8] px-3 py-2.5">
                  <div className="flex items-center gap-1 text-[12px] font-semibold text-navy"><Wallet className="h-3.5 w-3.5" />Being paid out</div>
                  <div className="mt-0.5 text-[18px] font-bold text-navy">{fmtCr(w.paying_out)} credits</div>
                  <div className="text-[11px] text-muted-foreground">{w.paying_out_to ? `To ${w.paying_out_to}` : "Nothing right now"}</div>
                </div>
              </div>
              <button type="button" onClick={() => setOpen(true)} disabled={!canWithdraw} className="tg-btn mt-3.5 h-12 w-full text-[16px] disabled:opacity-50">Withdraw to Mobile Money</button>
              <div className="mt-2 text-center text-[13px] text-muted-foreground">Minimum {w.min_withdraw_credits} credits ({creditsUgx(w.min_withdraw_credits)})</div>
            </div>

            <div className="px-5 pb-1.5 pt-[22px] text-[13px] font-semibold tracking-[0.03em] text-muted-foreground">BOUGHT CREDITS · FOR BOOSTS ONLY</div>
            <Link to="/me/credits" className="tg-card mx-4 flex items-center gap-3 p-3.5">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#FFF1E8] text-orange-ink"><Zap className="h-5 w-5" /></span>
              <span className="flex-1"><span className="block text-[17px] font-bold text-navy">{w.bought.toLocaleString()} credits</span><span className="block text-[13px] text-muted-foreground">Spend on boosts and campaigns. Can’t be withdrawn.</span></span>
              <span className="text-[15px] font-semibold text-orange-ink">Buy</span>
            </Link>

            <div className="px-4 pb-2.5 pt-[22px]"><h2 className="tg-h2">History</h2></div>
            {w.history.length ? (
              <div className="tg-card mx-4 overflow-hidden">
                {w.history.map((h, i) => {
                  const r = row(h);
                  return (
                    <div key={h.id}>
                      {i ? <div className="ml-[62px] h-[0.5px] bg-[rgba(60,60,67,0.16)]" /> : null}
                      <div className="flex items-center gap-3 px-3.5 py-3">
                        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-[10px] ${r.bg}`}>{r.icon}</span>
                        <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-semibold">{h.title}</span><span className="block text-[13px] text-muted-foreground">{r.sub}</span></span>
                        <span className={`text-[15px] font-bold ${r.amtCls}`}>{r.amt}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="mx-4"><EmptyCard title="Nothing here yet" sub="Join a campaign and share your link to start earning." action={<Link to="/promote" className="tg-btn h-10 px-4 text-[15px]">Find campaigns</Link>} /></div>
            )}
          </>
        )}
      </div>
      {w ? <WithdrawSheet open={open} onClose={() => setOpen(false)} w={w} /> : null}
    </div>
  );
}

function WithdrawSheet({ open, onClose, w }: { open: boolean; onClose: () => void; w: PeWallet }) {
  const qc = useQueryClient();
  const [credits, setCredits] = useState(fmtCr(w.available).replace(/,/g, ""));
  const [method, setMethod] = useState<"mtn" | "airtel">(w.last_account?.method || "mtn");
  const [account, setAccount] = useState(w.last_account?.account || "");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) setCredits(fmtCr(w.available).replace(/,/g, "")); }, [open, w.available]);
  const n = Math.round((Number(credits) || 0) * 10) / 10;
  const valid = n >= w.min_withdraw_credits && n <= w.available && account.replace(/\D/g, "").length >= 9;

  const submit = async () => {
    if (!valid || busy) return;
    setBusy(true);
    try {
      await apiClient.post("/promote/withdrawals", { credits: n, method, account });
      toast.success(`Withdrawal of ${creditsUgx(n)} requested`);
      qc.invalidateQueries({ queryKey: ["pe-wallet"] });
      qc.invalidateQueries({ queryKey: ["pe-summary"] });
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn’t request withdrawal");
    } finally {
      setBusy(false);
    }
  };
  const seg = (on: boolean) => `h-11 flex-1 rounded-xl text-[15px] font-semibold ${on ? "bg-[#FFF1E8] text-[#9A3412] shadow-[0_0_0_1.5px_#E8590C]" : "bg-white shadow-[0_0_0_0.5px_rgba(60,60,67,0.2)]"}`;
  return (
    <Sheet open={open} onClose={onClose} labelledBy="pe-wd-title">
      <h2 id="pe-wd-title" className="mt-5 text-[24px] font-bold tracking-[-0.02em] text-navy">Withdraw</h2>
      <p className="mt-1 text-[15px] text-muted-foreground">{fmtCr(w.available)} credits ready · {creditsUgx(w.available)}</p>
      <label htmlFor="pe-wd-n" className="mt-5 block text-[13px] font-semibold text-muted-foreground">CREDITS</label>
      <input id="pe-wd-n" inputMode="decimal" value={credits} onChange={(e) => setCredits(e.target.value.replace(/[^0-9.]/g, "").replace(/(\.\d).+$/, "$1"))}
        className="mt-1.5 h-12 w-full rounded-xl bg-[#F2F2F7] px-3.5 text-[17px] outline-none focus:shadow-[inset_0_0_0_1.5px_#E8590C]" />
      <div className="mt-1 text-[13px] text-muted-foreground">You’ll receive {creditsUgx(n)}</div>
      <div className="mt-4 text-[13px] font-semibold text-muted-foreground">SEND TO</div>
      <div className="mt-1.5 flex gap-2">
        <button type="button" className={seg(method === "mtn")} onClick={() => setMethod("mtn")}>MTN MoMo</button>
        <button type="button" className={seg(method === "airtel")} onClick={() => setMethod("airtel")}>Airtel Money</button>
      </div>
      <input aria-label="Mobile Money number" inputMode="tel" placeholder="07XX XXX XXX" value={account} onChange={(e) => setAccount(e.target.value)}
        className="mt-2 h-12 w-full rounded-xl bg-[#F2F2F7] px-3.5 text-[17px] outline-none focus:shadow-[inset_0_0_0_1.5px_#E8590C]" />
      <div className="mt-1 text-[13px] text-muted-foreground">Use a number registered in your name. Payouts are usually sent within 2 working days.</div>
      <button type="button" onClick={submit} disabled={!valid || busy} className="tg-btn mt-5 h-[52px] w-full text-[17px] disabled:opacity-50">
        {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : null}Withdraw {creditsUgx(n)}
      </button>
    </Sheet>
  );
}
