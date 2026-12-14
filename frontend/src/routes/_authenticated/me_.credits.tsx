import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Coins, Check, Info, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { apiClient } from "@/lib/api";
import { useAuth } from "@/hooks/use-auth";
import { useCreditWallet } from "@/hooks/use-credits";
import { BackBar, BottomBar, EmptyCard, GroupList, SkeletonBlock } from "@/components/tg";

export const Route = createFileRoute("/_authenticated/me_/credits")({
  staticData: { hideHeaderOnMobile: true, hideBottomNavOnMobile: true },
  head: () => ({ meta: [{ title: "Buy credits — Tuungane" }] }),
  component: BuyCreditsPage,
});

type Pkg = { id: string; name: string; credits: number; amount_ugx: number; active?: boolean; sort_order?: number };
type Tx = { id: string; amount: number; transaction_type: string; reason: string | null; created_at: string };
type Req = { id: string; package_id: string | null; package_name: string; credits_requested: number; amount_ugx: number; status: string; created_at: string };

const ugx = (n: number) => `UGX ${Math.round(n).toLocaleString("en-UG")}`;
const when = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });

function BuyCreditsPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const { balance } = useCreditWallet();
  const [pick, setPick] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<Pkg | null>(null);

  const { data: pkgs = [], isLoading } = useQuery({
    queryKey: ["credit-packages"],
    queryFn: async () => {
      const { data } = await apiClient<{ data: Pkg[] }>("/credits/packages");
      return (data || []).filter((p) => p.active !== false).sort((a, b) => (a.sort_order ?? a.credits) - (b.sort_order ?? b.credits));
    },
  });
  const { data: personal } = useQuery({
    queryKey: ["credits-personal", user?.id],
    queryFn: async () => (await apiClient<{ data: { transactions: Tx[]; requests: Req[] } }>("/credits/personal")).data,
    enabled: !!user,
  });

  // Default to the best-value pack (lowest price per credit).
  const best = pkgs.length ? pkgs.reduce((a, b) => (b.amount_ugx / b.credits < a.amount_ugx / a.credits ? b : a)) : null;
  useEffect(() => { if (!pick && pkgs.length) setPick((best ?? pkgs[0]).id); }, [pkgs, pick, best]);
  const selected = pkgs.find((p) => p.id === pick) ?? null;
  const pendingIds = new Set((personal?.requests ?? []).filter((r) => r.status === "pending").map((r) => r.package_id));
  const selectedPending = !!selected && pendingIds.has(selected.id);

  const request = async () => {
    if (!selected || busy) return;
    setBusy(true);
    try {
      await apiClient.post("/credits/requests", { package_id: selected.id });
      setSent(selected);
      qc.invalidateQueries({ queryKey: ["credits-personal"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not send the request");
    } finally {
      setBusy(false);
    }
  };

  const activity = [
    ...(personal?.requests ?? []).filter((r) => r.status === "pending").map((r) => ({ id: `r-${r.id}`, what: `${r.package_name} pack · waiting for payment`, at: r.created_at, amount: `+${r.credits_requested}`, color: "#854D0E" })),
    ...(personal?.transactions ?? []).map((t) => ({ id: `t-${t.id}`, what: t.reason || t.transaction_type.replace(/_/g, " "), at: t.created_at, amount: `${t.amount > 0 ? "+" : "−"}${Math.abs(t.amount)}`, color: t.amount >= 0 ? "#166534" : "#B42318" })),
  ].sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 8);

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto max-w-2xl">
        <BackBar to={user ? `/u/${user.id}` : "/"} label="Profile" />
        <div className="px-4 pt-0.5">
          <h1 className="tg-title">Buy credits</h1>
          <div className="mt-1 text-[15px] text-muted-foreground">Use credits to boost listings and feature posts.</div>
        </div>

        <div className="mx-4 mt-4 rounded-[20px] bg-navy p-4 text-white">
          <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[#FFB48A]"><Coins className="h-4 w-4" />Your balance</div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-[34px] font-bold tracking-tight">{(balance ?? 0).toLocaleString()}</span>
            <span className="text-[15px] text-white/70">credits</span>
          </div>
        </div>

        {sent && (
          <div className="tg-card mx-4 mt-3.5 flex items-center gap-3 p-3.5 shadow-[inset_0_0_0_1.5px_#15803D]">
            <span className="grid h-[38px] w-[38px] place-items-center rounded-full bg-green text-white"><Check className="h-5 w-5" strokeWidth={2.5} /></span>
            <div className="flex-1">
              <div className="text-[16px] font-bold text-navy">Request sent</div>
              <div className="text-[14px] text-muted-foreground">{sent.credits} credits · we’ll contact you to confirm payment</div>
            </div>
          </div>
        )}

        <div className="px-4 pb-2 pt-5"><h2 className="tg-h2 text-[18px]">Choose a pack</h2></div>
        {isLoading ? (
          <div className="px-4"><SkeletonBlock className="h-56" /></div>
        ) : pkgs.length === 0 ? (
          <div className="mx-4"><EmptyCard title="No credit packs available right now" sub="Please check back soon." /></div>
        ) : (
          <GroupList className="mx-4">
            {pkgs.map((p) => {
              const on = p.id === pick;
              const pending = pendingIds.has(p.id);
              return (
                <button key={p.id} type="button" role="radio" aria-checked={on} onClick={() => { setPick(p.id); setSent(null); }}
                  className={`flex w-full items-center gap-3 px-3.5 py-3.5 text-left ${on ? "bg-[#FFF8F3]" : "bg-white"}`}>
                  <span aria-hidden className={`box-border h-[22px] w-[22px] shrink-0 rounded-full bg-white ${on ? "border-[7px] border-orange-ink" : "border-2 border-[rgba(60,60,67,0.3)]"}`} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5 text-[16px] font-semibold">
                      {p.credits} credits
                      {best?.id === p.id && pkgs.length > 1 ? <span className="rounded-xl bg-orange-soft px-2 py-0.5 text-[11px] font-bold text-[#9A3412]">Best value</span> : null}
                      {pending ? <span className="rounded-xl bg-[#FFF4D6] px-2 py-0.5 text-[11px] font-bold text-[#854D0E]">Pending</span> : null}
                    </span>
                    <span className="block text-[13px] text-muted-foreground">{p.name} · UGX {Math.round(p.amount_ugx / p.credits)} per credit</span>
                  </span>
                  <span className="text-[16px] font-bold text-navy">{ugx(p.amount_ugx)}</span>
                </button>
              );
            })}
          </GroupList>
        )}

        <div className="mx-4 mt-3 flex gap-2.5 rounded-[14px] bg-white p-3 text-[13px] leading-relaxed text-[#3A3F47]">
          <Info className="mt-0.5 h-[18px] w-[18px] shrink-0 text-navy" />
          <span>Send a request and our team will contact you to confirm payment. Your credits are added as soon as it’s confirmed. Credits aren’t cash and can’t be withdrawn.</span>
        </div>

        <div className="px-4 pb-2 pt-5"><h2 className="tg-h2 text-[18px]">Recent activity</h2></div>
        {activity.length === 0 ? (
          <div className="mx-4 mb-6"><EmptyCard title="No activity yet" /></div>
        ) : (
          <GroupList className="mx-4 mb-6">
            {activity.map((a) => (
              <div key={a.id} className="tg-row">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[15px] first-letter:uppercase">{a.what}</div>
                  <div className="text-[12px] text-muted-foreground">{when(a.at)}</div>
                </div>
                <span className="text-[15px] font-bold" style={{ color: a.color }}>{a.amount}</span>
              </div>
            ))}
          </GroupList>
        )}

        <BottomBar>
          <button type="button" onClick={request} disabled={!selected || busy || selectedPending} className="tg-btn w-full disabled:opacity-50">
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {!selected ? "Choose a pack" : selectedPending ? "Request already pending" : `Request ${selected.credits} credits · ${ugx(selected.amount_ugx)}`}
          </button>
        </BottomBar>
      </div>
    </div>
  );
}
