import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Zap, Loader2, ImageIcon } from "lucide-react";
import { toast } from "sonner";
import { apiClient } from "@/lib/api";
import { useAuth } from "@/hooks/use-auth";
import { useCreditWallet, creditWalletQueryKey } from "@/hooks/use-credits";
import { useBoostPricing, activateBoost } from "@/hooks/use-boosts";
import { BackBar, BottomBar, EmptyCard, GroupList, SkeletonBlock } from "@/components/tg";

export const Route = createFileRoute("/_authenticated/me_/boost")({
  validateSearch: (s: Record<string, unknown>): { service?: string } => (typeof s.service === "string" ? { service: s.service } : {}),
  staticData: { hideHeaderOnMobile: true, hideBottomNavOnMobile: true },
  head: () => ({ meta: [{ title: "Boost a listing — Tuungane" }] }),
  component: BoostPage,
});

type Svc = { id: string; title: string; photos?: string[] | null; active: boolean; boost_expires_at?: string | null; profile?: { id: string; name: string; isPersonal?: boolean } | null };

const daysLeft = (iso?: string | null) => {
  if (!iso) return 0;
  const ms = new Date(iso).getTime() - Date.now();
  return ms > 0 ? Math.max(1, Math.ceil(ms / 86400000)) : 0;
};
const fmtDay = (d: Date) => d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });

function BoostPage() {
  const { user } = useAuth();
  const { service: preselect } = Route.useSearch();
  const qc = useQueryClient();
  const { balance } = useCreditWallet();
  const plans = useBoostPricing("boost_profile");
  const [svcId, setSvcId] = useState<string | null>(preselect ?? null);
  const [planId, setPlanId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  const { data: services = [], isLoading } = useQuery({
    queryKey: ["my-services", user?.id],
    queryFn: async () => (await apiClient<{ data: Svc[] }>("/services/me")).data || [],
    enabled: !!user,
  });
  const live = services.filter((s) => s.active);
  // Every service you own — yours as an individual and each business page's — grouped by who offers it.
  const groups = (() => {
    const m = new Map<string, { key: string; label: string; personal: boolean; items: Svc[] }>();
    for (const s of services) {
      const personal = !s.profile || !!s.profile.isPersonal;
      const k = personal ? "me" : s.profile!.id;
      if (!m.has(k)) m.set(k, { key: k, label: personal ? "As an individual" : s.profile!.name || "Business page", personal, items: [] });
      m.get(k)!.items.push(s);
    }
    return Array.from(m.values()).sort((a, b) => Number(b.personal) - Number(a.personal))
      .map((g) => ({ ...g, items: g.items.slice().sort((a, b) => Number(b.active) - Number(a.active)) }));
  })();

  useEffect(() => { if (!svcId && live.length) setSvcId((live.find((s) => !daysLeft(s.boost_expires_at)) ?? live[0]).id); }, [live, svcId]);
  useEffect(() => { if (!planId && plans.length) setPlanId(plans[Math.min(1, plans.length - 1)].id); }, [plans, planId]);

  const svc = live.find((s) => s.id === svcId) ?? null;
  const plan = plans.find((p) => p.id === planId) ?? null;
  const cost = plan?.credits_required ?? 0;
  const short = plan ? cost > (balance ?? 0) : false;
  const until = plan ? fmtDay(new Date(Date.now() + plan.duration_hours * 3600000)) : "—";
  const planLabel = (h: number) => (h >= 24 ? `${Math.round(h / 24)} day${h >= 48 ? "s" : ""}` : `${h} hours`);

  const boost = async () => {
    if (!svc || !plan || busy || short) return;
    setBusy(true);
    try {
      await activateBoost(plan.id, "profile_service", svc.id);
      setDone(`${svc.title} is boosted until ${until}`);
      qc.invalidateQueries({ queryKey: ["my-services"] });
      qc.invalidateQueries({ queryKey: creditWalletQueryKey(user?.id) });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not boost this listing");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto max-w-2xl">
        <BackBar to={user ? `/u/${user.id}` : "/"} label="Profile" />
        <div className="px-4 pt-0.5">
          <h1 className="tg-title">Boost a listing</h1>
          <div className="mt-1 text-[15px] text-muted-foreground">Show a service at the top of search and in Sponsored.</div>
        </div>

        <div className="px-4 pb-2 pt-[18px]"><h2 className="tg-h2 text-[18px]">1. Pick a service</h2></div>
        {isLoading ? (
          <div className="px-4"><SkeletonBlock className="h-40" /></div>
        ) : services.length === 0 ? (
          <div className="mx-4"><EmptyCard title="No services to boost yet" sub="List a service first, then come back to boost it." action={<Link to="/profiles/new" className="tg-btn h-10 px-4 text-[15px]">List a service</Link>} /></div>
        ) : (
          <div className="flex flex-col gap-3">
          {groups.map((g) => (
          <div key={g.key}>
          <div className="px-5 pb-1.5 text-[13px] font-semibold uppercase tracking-[0.03em] text-muted-foreground">{g.label}</div>
          <GroupList className="mx-4">
            {g.items.map((s) => {
              const on = s.id === svcId;
              const left = daysLeft(s.boost_expires_at);
              if (!s.active) {
                return (
                  <div key={s.id} className="flex w-full items-center gap-3 bg-white px-3.5 py-2.5 opacity-60">
                    {s.photos?.[0] ? <img src={s.photos[0]} alt="" className="h-12 w-12 shrink-0 rounded-[10px] object-cover grayscale" />
                      : <span className="grid h-12 w-12 shrink-0 place-items-center rounded-[10px] bg-background text-muted-foreground"><ImageIcon className="h-5 w-5" /></span>}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-semibold">{s.title}</span>
                      <span className="block text-[12px] text-muted-foreground">Hidden — <Link to="/me/services" className="font-semibold text-orange-ink">turn it on</Link> to boost</span>
                    </span>
                  </div>
                );
              }
              return (
                <button key={s.id} type="button" role="radio" aria-checked={on} onClick={() => { setSvcId(s.id); setDone(null); }}
                  className={`flex w-full items-center gap-3 px-3.5 py-2.5 text-left ${on ? "bg-[#FFF8F3]" : "bg-white"}`}>
                  {s.photos?.[0] ? <img src={s.photos[0]} alt="" className="h-12 w-12 shrink-0 rounded-[10px] object-cover" />
                    : <span className="grid h-12 w-12 shrink-0 place-items-center rounded-[10px] bg-background text-muted-foreground"><ImageIcon className="h-5 w-5" /></span>}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold">{s.title}</span>
                    <span className="block text-[12px] text-muted-foreground">{left ? `Boosted · ${left} day${left > 1 ? "s" : ""} left` : "Not boosted"}</span>
                  </span>
                  <span aria-hidden className={`box-border h-[22px] w-[22px] shrink-0 rounded-full bg-white ${on ? "border-[7px] border-orange-ink" : "border-2 border-[rgba(60,60,67,0.3)]"}`} />
                </button>
              );
            })}
          </GroupList>
          </div>
          ))}
          </div>
        )}

        <div className="px-4 pb-2 pt-5"><h2 className="tg-h2 text-[18px]">2. Choose how long</h2></div>
        {plans.length === 0 ? (
          <div className="mx-4"><EmptyCard title="Boosts aren’t available right now" /></div>
        ) : (
          <div className="grid grid-cols-3 gap-2 px-4">
            {plans.map((p) => {
              const on = p.id === planId;
              return (
                <button key={p.id} type="button" aria-pressed={on} onClick={() => { setPlanId(p.id); setDone(null); }}
                  className={`flex h-[88px] flex-col items-center justify-center gap-0.5 rounded-[14px] ${on ? "bg-[#FFF8F3] shadow-[0_0_0_1.5px_#E8590C]" : "bg-white shadow-[0_0_0_0.5px_rgba(60,60,67,0.2)]"}`}>
                  <span className="text-[17px] font-bold text-navy">{planLabel(p.duration_hours)}</span>
                  <span className="text-[13px] font-semibold text-orange-ink">{p.credits_required} credits</span>
                </button>
              );
            })}
          </div>
        )}

        <div className="tg-card mx-4 mt-5 flex flex-col gap-2 p-3.5 text-[14px]">
          <div className="flex justify-between gap-4"><span className="text-muted-foreground">Service</span><span className="truncate font-semibold">{svc?.title ?? "—"}</span></div>
          <div className="flex justify-between"><span className="text-muted-foreground">Runs until</span><span className="font-semibold">{until}</span></div>
          <div className="flex justify-between"><span className="text-muted-foreground">Your balance</span><span className="font-semibold">{(balance ?? 0).toLocaleString()} credits</span></div>
          <div className="h-[0.5px] bg-[rgba(60,60,67,0.16)]" />
          <div className="flex justify-between text-[16px]"><span className="font-semibold">Cost</span><span className="font-bold text-navy">{cost} credits</span></div>
        </div>

        {short && (
          <div className="mx-4 mt-3 rounded-xl bg-orange-soft px-3 py-2.5 text-[14px] text-orange-ink">
            You need {cost - (balance ?? 0)} more credits. <Link to="/me/credits" className="font-semibold underline">Buy credits</Link>
          </div>
        )}
        {done && (
          <div className="mx-4 mt-3 flex items-center gap-2 rounded-xl bg-green-soft px-3 py-2.5 text-[14px] font-semibold text-[#166534]"><Zap className="h-4 w-4" />{done}</div>
        )}
        <div className="h-6" />

        <BottomBar>
          <button type="button" onClick={boost} disabled={!svc || !plan || busy || short || !!done} className="tg-btn w-full disabled:opacity-50">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Zap className="h-5 w-5" />}
            {done ? "Boosted" : short ? "Not enough credits" : `Boost for ${cost} credits`}
          </button>
        </BottomBar>
      </div>
    </div>
  );
}
