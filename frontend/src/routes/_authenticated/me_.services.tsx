import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Plus, Star, Zap, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { apiClient } from "@/lib/api";
import { useAuth } from "@/hooks/use-auth";
import { BackBar, EmptyCard, Pill, SkeletonBlock, Switch, Toast } from "@/components/tg";
import { BoostDialog } from "@/components/BoostDialog";

export const Route = createFileRoute("/_authenticated/me_/services")({
  staticData: { hideHeaderOnMobile: true, hideBottomNavOnMobile: true },
  head: () => ({ meta: [{ title: "My services — Tuungane" }] }),
  component: MyServicesPage,
});

type MyService = {
  id: string;
  title: string;
  category_slug: string | null;
  subcategory?: string | null;
  photos?: string[] | null;
  active: boolean;
  is_primary?: boolean | null;
  price_fixed_ugx?: number | null;
  price_min_ugx?: number | null;
  price_guidance_ugx?: number | null;
  view_count?: number;
  contacts_count?: number;
  jobs_count?: number;
  boost_expires_at?: string | null;
};

function priceLine(s: MyService) {
  const n = s.price_min_ugx ?? s.price_fixed_ugx ?? s.price_guidance_ugx;
  return n ? `From UGX ${Number(n).toLocaleString("en-UG")}` : "Contact for price";
}

function daysLeft(iso?: string | null) {
  if (!iso) return 0;
  const ms = new Date(iso).getTime() - Date.now();
  return ms > 0 ? Math.max(1, Math.ceil(ms / 86400000)) : 0;
}

function MyServicesPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const nav = useNavigate();
  const [note, setNote] = useState("");
  const [boostFor, setBoostFor] = useState<MyService | null>(null);
  const key = ["my-services", user?.id];

  const { data: services = [], isLoading } = useQuery({
    queryKey: key,
    queryFn: async () => (await apiClient<{ data: MyService[] }>("/services/me")).data || [],
    enabled: !!user,
  });

  const patchLocal = (id: string, patch: Partial<MyService>) =>
    qc.setQueryData<MyService[]>(key, (old = []) => old.map((s) => (s.id === id ? { ...s, ...patch } : s)));

  const toggleActive = async (s: MyService) => {
    const next = !s.active;
    patchLocal(s.id, { active: next });
    try {
      await apiClient.patch(`/services/${s.id}`, { active: next });
      setNote(next ? `${s.title} is visible to customers` : `${s.title} is now hidden`);
      qc.invalidateQueries({ queryKey: ["browse-profiles"] });
    } catch (e) {
      patchLocal(s.id, { active: s.active });
      toast.error(e instanceof Error ? e.message : "Could not update service");
    }
  };

  const makeMain = async (s: MyService) => {
    if (s.is_primary) return;
    const prev = services;
    qc.setQueryData<MyService[]>(key, (old = []) => old.map((x) => ({ ...x, is_primary: x.id === s.id })));
    try {
      await apiClient.put(`/services/${s.id}/primary`, {});
      setNote(`${s.title} is now shown on your provider card`);
    } catch (e) {
      qc.setQueryData(key, prev);
      toast.error(e instanceof Error ? e.message : "Could not set main service");
    }
  };

  const remove = async (s: MyService) => {
    if (!window.confirm(`Delete “${s.title}”? This can’t be undone.`)) return;
    try {
      await apiClient.delete(`/services/${s.id}`);
      qc.setQueryData<MyService[]>(key, (old = []) => old.filter((x) => x.id !== s.id));
      setNote(`${s.title} was deleted`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not delete service");
    }
  };

  const activeCount = services.filter((s) => s.active).length;

  return (
    <div className="min-h-screen bg-background pb-16">
      <div className="mx-auto max-w-2xl">
        <BackBar to={user ? `/u/${user.id}` : "/"} label="Profile" />
        <div className="px-4 pt-0.5">
          <h1 className="tg-title">My services</h1>
          <div className="mt-1 text-[15px] text-muted-foreground">
            {isLoading ? "Loading…" : `${activeCount} active · ${services.length - activeCount} hidden`}
          </div>
        </div>
        <div className="px-4 pt-4">
          <Link to="/profiles/new" search={{ edit: undefined }} className="tg-btn w-full">
            <Plus className="h-[19px] w-[19px]" strokeWidth={2.5} /> List a new service
          </Link>
        </div>

        {note && <div className="mx-4 mt-3"><Toast>{note}</Toast></div>}

        <div className="flex flex-col gap-3.5 p-4">
          {isLoading && [0, 1].map((i) => <SkeletonBlock key={i} className="h-56" />)}
          {!isLoading && services.length === 0 && (
            <EmptyCard title="No services yet" sub="List your first service so customers nearby can find you." />
          )}
          {services.map((s) => {
            const boosted = daysLeft(s.boost_expires_at);
            const img = s.photos?.[0];
            return (
              <div key={s.id} className={`tg-card overflow-hidden transition-opacity ${s.active ? "" : "opacity-70"}`}>
                <Link to="/service/$id" params={{ id: s.id }} className="flex gap-3 p-3">
                  {img ? (
                    <img src={img} alt="" className={`h-[76px] w-[76px] shrink-0 rounded-xl object-cover ${s.active ? "" : "grayscale"}`} />
                  ) : (
                    <div className="h-[76px] w-[76px] shrink-0 rounded-xl bg-black/5" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex flex-wrap gap-1.5">
                      {s.is_primary && <Pill tone="navy"><Star className="h-[11px] w-[11px]" />Main service</Pill>}
                      {boosted > 0 && <Pill tone="orange"><Zap className="h-[11px] w-[11px]" />Boosted · {boosted} day{boosted > 1 ? "s" : ""} left</Pill>}
                      {!s.active && <Pill tone="gray">Hidden</Pill>}
                    </div>
                    <div className="truncate text-[16px] font-semibold tracking-tight">{s.title}</div>
                    <div className="truncate text-[13px] text-muted-foreground">{[s.category_slug, s.subcategory].filter(Boolean).join(" · ")}</div>
                    <div className="mt-0.5 text-[14px] font-bold text-navy">{priceLine(s)}</div>
                  </div>
                </Link>
                <div className="grid grid-cols-3 border-t-[0.5px] border-black/10 py-2 text-center">
                  {[["Views", s.view_count ?? 0], ["Contacts", s.contacts_count ?? 0], ["Jobs", s.jobs_count ?? 0]].map(([l, v]) => (
                    <div key={l as string}>
                      <div className="text-[15px] font-bold text-navy">{Number(v).toLocaleString()}</div>
                      <div className="text-[11px] text-muted-foreground">{l}</div>
                    </div>
                  ))}
                </div>
                <div className="flex items-center gap-2.5 border-t-[0.5px] border-black/10 px-3.5 py-3">
                  <span className="flex-1 text-[15px]">Active (visible to customers)</span>
                  <Switch checked={s.active} onChange={() => toggleActive(s)} label={`Show ${s.title} to customers`} />
                </div>
                <div className="grid grid-cols-4 border-t-[0.5px] border-black/10">
                  <button type="button" onClick={() => nav({ to: "/profiles/new", search: { edit: s.id } })}
                    className="flex h-11 items-center justify-center gap-1.5 text-[14px] font-semibold text-navy">
                    <Pencil className="h-4 w-4" />Edit
                  </button>
                  <button type="button" onClick={() => (boosted ? null : setBoostFor(s))}
                    className="flex h-11 items-center justify-center gap-1.5 border-x-[0.5px] border-black/10 text-[14px] font-semibold text-orange-ink">
                    <Zap className="h-4 w-4" />{boosted ? "Boosted" : "Boost"}
                  </button>
                  <button type="button" onClick={() => makeMain(s)}
                    className={`flex h-11 items-center justify-center gap-1.5 border-r-[0.5px] border-black/10 text-[14px] font-semibold ${s.is_primary ? "text-navy" : "text-muted-foreground"}`}>
                    <Star className="h-4 w-4" />{s.is_primary ? "Main" : "Set main"}
                  </button>
                  <button type="button" onClick={() => remove(s)} aria-label={`Delete ${s.title}`}
                    className="flex h-11 items-center justify-center gap-1.5 text-[14px] font-semibold text-[#B42318]">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {boostFor && (
        <BoostDialog
          open={!!boostFor}
          onClose={() => setBoostFor(null)}
          boostType="boost_profile"
          entityType="profile_service"
          entityId={boostFor.id}
          title={`Boost “${boostFor.title}”`}
          description="Show this service at the top of search and in Sponsored on the home screen."
          onActivated={() => {
            setNote(`${boostFor.title} is boosted`);
            qc.invalidateQueries({ queryKey: key });
          }}
        />
      )}
    </div>
  );
}
