import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { MousePointer2, Eye, Wallet, ShoppingBag } from "lucide-react";
import { apiClient } from "@/lib/api";
import { useAuth } from "@/hooks/use-auth";
import { EmptyCard, Pill, SkeletonBlock, StatTile } from "@/components/tg";
import { AffHeader, AffTabs, type AffLink, compact, displayUrl, fmt } from "@/components/affiliate/shared";

export const Route = createFileRoute("/_authenticated/affiliate/links/")({
  staticData: { hideHeaderOnMobile: true },
  head: () => ({ meta: [{ title: "My promotion links — Tuungane" }] }),
  component: MyLinksPage,
});

function useMyAffLinks() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["affiliate-links", user?.id],
    queryFn: async () => (await apiClient<{ data: AffLink[] }>("/affiliate/links")).data || [],
    enabled: !!user,
  });
}

function linkState(l: AffLink): { label: string; tone: "green" | "gray" | "amber" } {
  const st = l.product?.status;
  if (!l.active || st === "ended") return { label: "Ended", tone: "gray" };
  if (st === "paused") return { label: "Paused", tone: "amber" };
  if ((l.product?.budget_left_ugx ?? 0) <= 0) return { label: "Budget used", tone: "gray" };
  return { label: "Active", tone: "green" };
}

function MyLinksPage() {
  const { data: links = [], isLoading, error } = useMyAffLinks();
  const clicks = links.reduce((s, l) => s + l.clicks, 0);
  const views = links.reduce((s, l) => s + l.views_verified, 0);
  const earned = links.reduce((s, l) => s + l.earned_ugx, 0);
  const active = links.filter((l) => linkState(l).label === "Active").length;

  return (
    <div className="min-h-screen bg-background pb-28">
      <div className="mx-auto max-w-2xl">
        <AffHeader />
        <div className="px-4 pt-0.5"><h1 className="tg-title">Promote &amp; Earn</h1></div>
        <AffTabs current="links" />

        <div className="mx-4 mt-4 grid grid-cols-3 gap-2.5">
          <StatTile icon={<MousePointer2 className="h-[13px] w-[13px]" />} label="Clicks" value={compact(clicks)} />
          <StatTile icon={<Eye className="h-[13px] w-[13px]" />} label="Views" value={compact(views)} />
          <StatTile icon={<Wallet className="h-[13px] w-[13px]" />} label="Earned" value={fmt(earned)} tone="green" />
        </div>

        <div className="flex items-center justify-between px-4 pb-2.5 pt-5">
          <h2 className="tg-h2 text-[20px]">Your links</h2>
          <span className="text-[14px] text-muted-foreground">{active} active · {links.length - active} ended</span>
        </div>

        <div className="flex flex-col gap-3 px-4">
          {isLoading && [0, 1].map((i) => <SkeletonBlock key={i} className="h-32" />)}
          {error && <EmptyCard title="Couldn’t load your links" sub={error instanceof Error ? error.message : undefined} />}
          {!isLoading && !error && links.length === 0 && (
            <EmptyCard title="No links yet" sub="Pick a product and generate your first tracking link."
              action={<Link to="/affiliate" className="tg-btn h-10 px-4 text-[15px]">Browse products</Link>} />
          )}
          {links.map((l) => {
            const s = linkState(l);
            return (
              <Link key={l.id} to="/affiliate/links/$id" params={{ id: l.id }} className="tg-card block p-3">
                <div className="flex items-center gap-3">
                  {l.product?.image_url ? (
                    <img src={l.product.image_url} alt="" className="h-[52px] w-[52px] rounded-xl object-cover" />
                  ) : (
                    <div className="grid h-[52px] w-[52px] place-items-center rounded-xl bg-orange-soft text-orange-ink"><ShoppingBag className="h-5 w-5" /></div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[16px] font-semibold">{l.product?.title ?? "Product"}</div>
                    <div className="truncate text-[13px] text-muted-foreground">{displayUrl(l.code)}</div>
                  </div>
                  <Pill tone={s.tone}>{s.label}</Pill>
                </div>
                <div className="mt-3 grid grid-cols-3 border-t-[0.5px] border-black/10 pt-2.5 text-center">
                  <div><div className="text-[16px] font-bold text-navy">{fmt(l.clicks)}</div><div className="text-[12px] text-muted-foreground">Clicks</div></div>
                  <div><div className="text-[16px] font-bold text-navy">{compact(l.views_verified)}</div><div className="text-[12px] text-muted-foreground">Views</div></div>
                  <div><div className="text-[16px] font-bold text-[#166534]">{fmt(l.earned_ugx)}</div><div className="text-[12px] text-muted-foreground">UGX earned</div></div>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
