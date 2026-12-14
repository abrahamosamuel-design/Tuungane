import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Heart, MapPin, ImageIcon, BadgeCheck } from "lucide-react";
import { toast } from "sonner";
import { apiClient } from "@/lib/api";
import { useAuth } from "@/hooks/use-auth";
import { Avatar, BackBar, EmptyCard, GroupList, SkeletonBlock } from "@/components/tg";

export const Route = createFileRoute("/_authenticated/me_/saved")({
  staticData: { hideHeaderOnMobile: true },
  head: () => ({ meta: [{ title: "Saved — Tuungane" }] }),
  component: SavedPage,
});

type SavedService = { id: string; title: string; photo: string | null; price: number | null; price_type: string | null; location: string };
type SavedProvider = { id: string; name: string; avatar_url: string | null; trade: string | null; location: string; verified: boolean };
type Saved = { services: SavedService[]; providers: SavedProvider[] };
type Removed = { kind: "service"; item: SavedService; index: number } | { kind: "provider"; item: SavedProvider; index: number };

const priceLabel = (s: SavedService) =>
  s.price ? `${s.price_type === "starting_from" ? "From " : ""}UGX ${Math.round(s.price).toLocaleString("en-UG")}` : "Contact for price";

function SavedPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [tab, setTab] = useState<"services" | "providers">("services");
  const [removed, setRemoved] = useState<Removed | null>(null);
  const timer = useRef<number | null>(null);
  const key = ["saved-list", user?.id];

  const { data, isLoading, error } = useQuery({
    queryKey: key,
    enabled: !!user,
    queryFn: async () => (await apiClient<{ data: Saved }>("/saved")).data ?? { services: [], providers: [] },
  });
  const services = data?.services ?? [];
  const providers = data?.providers ?? [];

  const patch = (fn: (d: Saved) => Saved) => qc.setQueryData<Saved>(key, (old) => fn(old ?? { services: [], providers: [] }));
  const showUndo = (r: Removed) => {
    setRemoved(r);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setRemoved(null), 5000);
  };

  const removeService = async (s: SavedService) => {
    const index = services.findIndex((x) => x.id === s.id);
    patch((d) => ({ ...d, services: d.services.filter((x) => x.id !== s.id) }));
    showUndo({ kind: "service", item: s, index });
    try {
      await apiClient.delete(`/saved/services/${s.id}`);
      qc.invalidateQueries({ queryKey: ["saved-ids"] });
    } catch {
      toast.error("Couldn’t remove it");
      qc.invalidateQueries({ queryKey: key });
    }
  };
  const removeProvider = async (p: SavedProvider) => {
    const index = providers.findIndex((x) => x.id === p.id);
    patch((d) => ({ ...d, providers: d.providers.filter((x) => x.id !== p.id) }));
    showUndo({ kind: "provider", item: p, index });
    try {
      await apiClient.post("/social/saved_providers/toggle", { provider_user_id: p.id });
      qc.invalidateQueries({ queryKey: ["saved-ids"] });
    } catch {
      toast.error("Couldn’t remove them");
      qc.invalidateQueries({ queryKey: key });
    }
  };
  const undo = async () => {
    const r = removed;
    if (!r) return;
    setRemoved(null);
    try {
      if (r.kind === "service") {
        patch((d) => { const a = d.services.slice(); a.splice(r.index, 0, r.item); return { ...d, services: a }; });
        await apiClient.put(`/saved/services/${r.item.id}`, {});
      } else {
        patch((d) => { const a = d.providers.slice(); a.splice(r.index, 0, r.item); return { ...d, providers: a }; });
        await apiClient.post("/social/saved_providers/toggle", { provider_user_id: r.item.id });
      }
      qc.invalidateQueries({ queryKey: ["saved-ids"] });
    } catch {
      toast.error("Couldn’t undo");
      qc.invalidateQueries({ queryKey: key });
    }
  };

  return (
    <div className="min-h-screen bg-background pb-28">
      <div className="mx-auto max-w-3xl">
        <BackBar to={user ? `/u/${user.id}` : "/"} label="Profile" />
        <div className="px-4 pt-0.5">
          <h1 className="tg-title">Saved</h1>
          <div className="mt-1 text-[15px] text-muted-foreground">Services and providers you’ve hearted.</div>
        </div>

        <div className="px-4 pt-4">
          <div role="tablist" className="grid grid-cols-2 rounded-xl bg-[rgba(118,118,128,0.12)] p-0.5">
            {([["services", "Services", services.length], ["providers", "Providers", providers.length]] as const).map(([k, label, n]) => (
              <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
                className={`h-9 rounded-[10px] text-[14px] font-semibold transition-all ${tab === k ? "bg-white text-navy shadow-[0_2px_6px_rgba(0,0,0,0.08)]" : "text-muted-foreground"}`}>
                {label}{data ? <span className="ml-1 font-medium opacity-60">{n}</span> : null}
              </button>
            ))}
          </div>
        </div>

        {removed && (
          <div role="status" className="mx-4 mt-3 flex items-center justify-between rounded-xl bg-navy px-3 py-2.5 text-[14px] text-white">
            <span className="truncate">Removed {removed.kind === "service" ? removed.item.title : removed.item.name}</span>
            <button type="button" onClick={undo} className="ml-3 shrink-0 font-bold text-[#FFB48A]">Undo</button>
          </div>
        )}

        {isLoading ? (
          <div className="grid grid-cols-2 gap-3 p-4">{[0, 1, 2, 3].map((i) => <SkeletonBlock key={i} className="h-56" />)}</div>
        ) : error ? (
          <div className="p-4"><EmptyCard title="Couldn’t load your saved list" sub={error instanceof Error ? error.message : "Please try again."} /></div>
        ) : tab === "services" ? (
          services.length === 0 ? (
            <div className="p-4"><EmptyCard title="No saved services yet" sub="Tap ♡ on any service to save it here." action={<Link to="/" className="tg-btn h-10 px-4 text-[15px]">Browse services</Link>} /></div>
          ) : (
            <div className="grid grid-cols-2 gap-3 p-4 md:grid-cols-3">
              {services.map((s) => (
                <div key={s.id} className="relative overflow-hidden rounded-2xl bg-white">
                  <Link to="/service/$id" params={{ id: s.id }} className="flex flex-col transition-transform active:scale-[0.98]">
                    <span className="block h-[168px] bg-background md:h-[230px]">
                      {s.photo ? <img src={s.photo} alt="" loading="lazy" className="h-full w-full object-cover" />
                        : <span className="grid h-full w-full place-items-center text-muted-foreground"><ImageIcon className="h-6 w-6" /></span>}
                    </span>
                    <span className="flex flex-col gap-0.5 px-3 pb-3 pt-2.5">
                      <span className="line-clamp-2 text-[15px] font-semibold leading-[1.3] tracking-[-0.01em]">{s.title}</span>
                      {s.location ? (
                        <span className="mt-0.5 flex min-w-0 items-center gap-[3px] text-[12px] text-muted-foreground"><MapPin className="h-[13px] w-[13px] shrink-0" /><span className="truncate">{s.location}</span></span>
                      ) : null}
                      <span className="mt-1 text-[13px] font-bold text-orange-ink">{priceLabel(s)}</span>
                    </span>
                  </Link>
                  <button type="button" onClick={() => removeService(s)} aria-label={`Remove ${s.title} from saved`}
                    className="tg-glass-light absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full">
                    <Heart className="h-[17px] w-[17px] fill-[#E8590C] text-[#E8590C]" />
                  </button>
                </div>
              ))}
            </div>
          )
        ) : providers.length === 0 ? (
          <div className="p-4"><EmptyCard title="No saved providers yet" sub="Tap ♡ on a provider’s profile to save them here." /></div>
        ) : (
          <GroupList className="m-4">
            {providers.map((p) => (
              <div key={p.id} className="tg-row">
                <Link to="/u/$id" params={{ id: p.id }} className="flex min-w-0 flex-1 items-center gap-3">
                  <Avatar name={p.name} src={p.avatar_url} size={44} />
                  <span className="min-w-0">
                    <span className="flex items-center gap-1 text-[16px] font-semibold">
                      <span className="truncate">{p.name}</span>{p.verified ? <BadgeCheck className="h-4 w-4 shrink-0 text-green" aria-label="Verified" /> : null}
                    </span>
                    <span className="block truncate text-[13px] text-muted-foreground">{[p.trade, p.location].filter(Boolean).join(" · ") || "Provider"}</span>
                  </span>
                </Link>
                <button type="button" onClick={() => removeProvider(p)} aria-label={`Remove ${p.name} from saved`}
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-orange-soft">
                  <Heart className="h-[17px] w-[17px] fill-[#E8590C] text-[#E8590C]" />
                </button>
              </div>
            ))}
          </GroupList>
        )}
      </div>
    </div>
  );
}
