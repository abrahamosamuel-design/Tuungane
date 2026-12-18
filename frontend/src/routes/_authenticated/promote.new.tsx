import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ImageIcon, Info, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { apiClient } from "@/lib/api";
import { useAuth } from "@/hooks/use-auth";
import { useUserLocation } from "@/hooks/use-user-location";
import { BackBar, BottomBar, EmptyCard, SkeletonBlock } from "@/components/tg";
import { fmtCr, ugx } from "@/lib/promote";

export const Route = createFileRoute("/_authenticated/promote/new")({
  validateSearch: (s: Record<string, unknown>): { service?: string } => (typeof s.service === "string" ? { service: s.service } : {}),
  staticData: { hideHeaderOnMobile: true, hideBottomNavOnMobile: true },
  head: () => ({ meta: [{ title: "Start a campaign — Tuungane" }] }),
  component: NewCampaignPage,
});

type Svc = { id: string; title: string; photos?: string[] | null; active: boolean };
type ProviderSettings = { nationwide: boolean; pilot_area: string; customer_bonuses: boolean; approve_hours: number; fee_share: number };

function Opt({ on, onClick, label, sub }: { on: boolean; onClick: () => void; label: ReactNode; sub?: string }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick}
      className={`min-h-[52px] flex-1 rounded-xl px-1 ${on ? "bg-[#FFF1E8] shadow-[0_0_0_1.5px_#E8590C]" : "bg-white shadow-[0_0_0_0.5px_rgba(60,60,67,0.2)]"}`}>
      <span className={`block text-[15px] font-bold ${on ? "text-[#9A3412]" : "text-navy"}`}>{label}</span>
      {sub ? <span className={`block text-[11px] ${on ? "text-[#9A3412]" : "text-muted-foreground"}`}>{sub}</span> : null}
    </button>
  );
}
const H = ({ n, children }: { n: number; children: ReactNode }) => <div className="px-4 pb-2 pt-5"><h2 className="tg-h2 text-[18px]">{n}. {children}</h2></div>;

function NewCampaignPage() {
  const { user } = useAuth();
  const { service: pre } = Route.useSearch();
  const { location } = useUserLocation();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const { data: services = [], isLoading } = useQuery({
    queryKey: ["my-services", user?.id],
    queryFn: async () => (await apiClient<{ data: Svc[] }>("/services/me")).data || [],
    enabled: !!user,
  });
  const { data: settings } = useQuery({
    queryKey: ["pe-provider-settings"],
    queryFn: async () => (await apiClient<{ data: ProviderSettings }>("/promote/provider/settings")).data,
  });
  const live = services.filter((s) => s.active);

  const [svcId, setSvcId] = useState<string | null>(pre ?? null);
  const [picking, setPicking] = useState(false);
  const [budget, setBudget] = useState(100000);
  const [other, setOther] = useState("");
  const [rewardPick, setRewardPick] = useState<number>(1000);
  const [rewardCustom, setRewardCustom] = useState<string | null>(null);
  const [bonus, setBonus] = useState(5);
  const [days, setDays] = useState<7 | 14 | 30>(30);
  const [area, setArea] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (!svcId && live.length) setSvcId(live[0].id); }, [live, svcId]);
  useEffect(() => {
    if (area) return;
    const t = [location?.town || location?.area, location?.district].filter(Boolean).join(", ");
    if (t) setArea(t);
    else if (settings && !settings.nationwide) setArea(settings.pilot_area);
  }, [location, settings, area]);

  const bonusOn = settings?.customer_bonuses ?? true;
  const total = other ? Math.floor(Number(other) / 1000) * 1000 : budget;
  // All money maths in shillings (whole numbers); 1 credit = UGX 1,000
  const feeUgx = Math.round(total * (settings?.fee_share ?? 0.1));
  const poolUgx = total - feeUgx;
  const rewardUgx = rewardCustom !== null ? Number(rewardCustom || 0) : rewardPick;
  const rewardOk = rewardUgx >= 100 && rewardUgx <= 10000 && rewardUgx % 100 === 0;
  const bonusUgx = bonusOn ? bonus * 1000 : 0;
  const perCustomer = rewardUgx + bonusUgx;
  const svc = live.find((s) => s.id === svcId) ?? null;
  const areaOk = !settings || settings.nationwide || area.toLowerCase().includes(settings.pilot_area.toLowerCase());
  const valid = !!svc && total >= 20000 && rewardOk && poolUgx >= perCustomer && !!area.trim() && areaOk;

  // Rough guide, assuming about 1 in 10 enquiries becomes a customer
  const example = useMemo(() => {
    if (poolUgx <= 0 || !rewardOk) return "";
    if (!bonusUgx) return `Up to ${Math.floor(poolUgx / rewardUgx).toLocaleString()} enquiries at ${ugx(rewardUgx)} each`;
    const cust = Math.max(1, Math.floor(poolUgx / (rewardUgx * 10 + bonusUgx)));
    const enq = Math.floor((poolUgx - cust * bonusUgx) / rewardUgx);
    return `e.g. ${enq.toLocaleString()} enquiries + ${cust} customers`;
  }, [poolUgx, rewardUgx, rewardOk, bonusUgx]);

  const submit = async () => {
    if (!valid || busy) return;
    setBusy(true);
    try {
      const { data } = await apiClient.post<{ data: { id: string } }>("/promote/provider/campaigns", {
        service_id: svc!.id, budget_ugx: total, reward_per_enquiry_ugx: rewardUgx, bonus_per_customer: bonusOn ? bonus : 0, duration_days: days, area: area.trim(),
      });
      qc.invalidateQueries({ queryKey: ["pe-provider"] });
      navigate({ to: "/promote/manage/$id", params: { id: data.id } });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn’t start the campaign");
    } finally {
      setBusy(false);
    }
  };

  if (isLoading) return <div className="mx-auto max-w-2xl p-4"><SkeletonBlock className="h-[400px]" /></div>;
  if (!live.length) {
    return (
      <div className="min-h-screen bg-background"><div className="mx-auto max-w-2xl">
        <BackBar to="/promote" label="Promote & Earn" />
        <div className="px-4"><EmptyCard title="List a service first" sub="Campaigns promote one of your services. Post one, then come back." action={<Link to="/profiles/new" className="tg-btn h-10 px-4 text-[15px]">Post a service</Link>} /></div>
      </div></div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto max-w-2xl">
        <BackBar to="/promote/manage" label="Campaigns" />
        <div className="px-4 pt-0.5">
          <h1 className="tg-title">Start a campaign</h1>
          <p className="mt-1.5 text-[15px] leading-snug text-muted-foreground">Promoters share your service. You only pay for people who get in touch.</p>
        </div>

        <H n={1}>Service to promote</H>
        <div className="tg-card mx-4 overflow-hidden">
          {(picking ? live : svc ? [svc] : []).map((s) => (
            <button key={s.id} type="button" onClick={() => { if (picking) { setSvcId(s.id); setPicking(false); } else setPicking(true); }}
              className={`flex w-full items-center gap-3 border-b-[0.5px] border-[rgba(60,60,67,0.12)] px-3.5 py-2.5 text-left last:border-0 ${picking && s.id === svcId ? "bg-[#FFF8F3]" : ""}`}>
              {s.photos?.[0] ? <img src={s.photos[0]} alt="" className="h-12 w-12 shrink-0 rounded-[10px] object-cover" /> : <span className="grid h-12 w-12 shrink-0 place-items-center rounded-[10px] bg-background text-muted-foreground"><ImageIcon className="h-5 w-5" /></span>}
              <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{s.title}</span>
              {!picking && live.length > 1 ? <span className="text-[15px] font-semibold text-orange-ink">Change</span> : null}
            </button>
          ))}
        </div>

        <H n={2}>Budget</H>
        <div className="flex gap-2 px-4">
          {[50000, 100000, 200000].map((v) => <Opt key={v} on={!other && budget === v} onClick={() => { setOther(""); setBudget(v); }} label={v.toLocaleString()} />)}
          <Opt on={!!other} onClick={() => setOther(String(budget))} label="Other" />
        </div>
        {other ? (
          <input autoFocus inputMode="numeric" aria-label="Budget in UGX" value={other} onChange={(e) => setOther(e.target.value.replace(/\D/g, ""))}
            className="mx-4 mt-2 h-12 w-[calc(100%-32px)] rounded-xl bg-white px-3.5 text-[17px] shadow-[0_0_0_0.5px_rgba(60,60,67,0.2)] outline-none focus:shadow-[0_0_0_1.5px_#E8590C]" />
        ) : null}
        <div className="px-5 pt-1.5 text-[13px] text-muted-foreground">UGX · minimum 20,000 · paid once, before the campaign starts</div>

        <H n={3}>Reward per enquiry</H>
        <div className="flex gap-2 px-4">
          {[200, 500, 1000].map((v) => (
            <Opt key={v} on={rewardCustom === null && rewardPick === v} onClick={() => { setRewardCustom(null); setRewardPick(v); }}
              label={v.toLocaleString()} sub={`${v / 1000} credit`} />
          ))}
          <Opt on={rewardCustom !== null} onClick={() => setRewardCustom(rewardCustom ?? String(rewardPick))} label="Custom" />
        </div>
        {rewardCustom !== null ? (
          <label className="mx-4 mt-2 flex h-[52px] items-center gap-2 rounded-xl bg-white px-3.5 shadow-[0_0_0_1.5px_#E8590C]">
            <span className="text-[17px] text-muted-foreground">UGX</span>
            <input autoFocus inputMode="numeric" aria-label="Reward per enquiry in UGX" value={rewardCustom}
              onChange={(e) => setRewardCustom(e.target.value.replace(/\D/g, "").slice(0, 5))}
              className="min-w-0 flex-1 bg-transparent text-[20px] font-bold text-navy outline-none" />
            {rewardOk ? <span className="rounded-[10px] bg-[#FFF1E8] px-2.5 py-1 text-[13px] font-bold text-[#9A3412]">= {fmtCr(rewardUgx / 1000)} credit{rewardUgx === 1000 ? "" : "s"}</span> : null}
          </label>
        ) : null}
        <div className={`px-5 pt-1.5 text-[13px] ${rewardCustom !== null && !rewardOk ? "font-semibold text-[#B91C1C]" : "text-muted-foreground"}`}>
          {rewardCustom !== null && !rewardOk ? "Use UGX 100 to 10,000, in steps of 100 (e.g. 100, 300, 1,500)." : "Any amount from UGX 100, in steps of 100. Higher rewards attract more promoters."}
        </div>

        {bonusOn ? (
          <>
            <H n={4}>Bonus when they become a customer</H>
            <div className="flex gap-2 px-4">{[0, 5, 10].map((v) => <Opt key={v} on={bonus === v} onClick={() => setBonus(v)} label={v ? `${v} credits` : "None"} sub={v ? ugx(v * 1000) : undefined} />)}</div>
            <div className="px-5 pt-1.5 text-[13px] text-muted-foreground">Paid only when you confirm the booking or payment.</div>
          </>
        ) : null}

        <H n={bonusOn ? 5 : 4}>How long and where</H>
        <div className="mx-4 flex gap-1.5 rounded-xl bg-[rgba(118,118,128,0.12)] p-[3px]">
          {([7, 14, 30] as const).map((d) => (
            <button key={d} type="button" onClick={() => setDays(d)} className={`h-10 flex-1 rounded-[10px] text-[15px] font-semibold ${days === d ? "bg-white shadow-[0_1px_3px_rgba(0,0,0,0.12)]" : ""}`}>{d} days</button>
          ))}
        </div>
        <label className="tg-card mx-4 mt-2 flex items-center gap-3 px-3.5 py-3 text-[15px]">
          <span className="shrink-0">Promoters in</span>
          <input value={area} onChange={(e) => setArea(e.target.value)} placeholder="Town or area" className="min-w-0 flex-1 bg-transparent text-right font-semibold outline-none" />
        </label>
        {settings && !settings.nationwide ? (
          <div className={`px-5 pt-1.5 text-[13px] ${areaOk ? "text-muted-foreground" : "font-semibold text-[#B91C1C]"}`}>Promote &amp; Earn is running in {settings.pilot_area} for now.</div>
        ) : null}

        <div className="px-4 pb-2 pt-5"><h2 className="tg-h2 text-[18px]">Summary</h2></div>
        <div className="tg-card mx-4 flex flex-col gap-2.5 p-3.5">
          <div className="flex h-2.5 overflow-hidden rounded-full"><div className="bg-[#15803D]" style={{ width: "90%" }} /><div className="flex-1 bg-navy" /></div>
          <div className="flex items-baseline justify-between text-[15px]">
            <span><span className="mr-1.5 inline-block h-[9px] w-[9px] rounded-[3px] bg-[#15803D]" />Promoter rewards (90%)<span className="block text-[12px] text-muted-foreground">{example}</span></span>
            <span>{ugx(poolUgx)}</span>
          </div>
          <div className="flex items-baseline justify-between text-[15px]"><span><span className="mr-1.5 inline-block h-[9px] w-[9px] rounded-[3px] bg-navy" />Tuungane fee (10%)</span><span>{ugx(feeUgx)}</span></div>
          <div className="h-[0.5px] bg-[rgba(60,60,67,0.16)]" />
          <div className="flex justify-between text-[16px] font-semibold"><span>Total to pay</span><span className="font-bold text-navy">{ugx(total)}</span></div>
        </div>
        <div className="mx-4 mt-3 flex gap-2.5 rounded-[14px] bg-[#EEF2F8] px-3.5 py-3">
          <Info className="mt-px h-[18px] w-[18px] shrink-0 text-navy" />
          <span className="text-[13px] leading-relaxed text-navy">You have {settings?.approve_hours ?? 72} hours to report a fake enquiry. Reward money not used by the end comes back to you as credits for boosts.</span>
        </div>

        <BottomBar>
          <div className="w-full">
          <button type="button" onClick={submit} disabled={!valid || busy} className="tg-btn h-[52px] w-full text-[17px] disabled:opacity-50">
            {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : null}Continue to pay {ugx(total)}
          </button>
          <div className="mt-2 text-center text-[13px] text-muted-foreground">Goes live once Tuungane confirms your payment</div>
          </div>
        </BottomBar>
      </div>
    </div>
  );
}
