import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { MousePointer2, Eye, Link2, Copy, ChevronRight, ShoppingBag, CheckCircle2, ChevronDown, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { apiClient } from "@/lib/api";
import { useAuth } from "@/hooks/use-auth";
import { EmptyCard, SkeletonBlock } from "@/components/tg";
import { AffHeader, AffTabs, type AffProduct, compact, copyLink, displayUrl, fmt, useAffSummary } from "@/components/affiliate/shared";

export const Route = createFileRoute("/_authenticated/affiliate/")({
  // Replaced by Promote & Earn (/promote); old shared links under /r/ still work.
  beforeLoad: () => { throw redirect({ to: "/promote" }); },
  staticData: { hideHeaderOnMobile: true },
  head: () => ({ meta: [{ title: "Promote & Earn — Tuungane" }] }),
  component: AffiliateHome,
});

function AffiliateHome() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const nav = useNavigate();
  const [sort, setSort] = useState<"pay" | "recent">("pay");
  const [busy, setBusy] = useState<string | null>(null);
  const { data: summary } = useAffSummary();
  const { data: products = [], isLoading, error } = useQuery({
    queryKey: ["affiliate-products", user?.id, sort],
    queryFn: async () => (await apiClient<{ data: AffProduct[] }>(`/affiliate/products?sort=${sort}`)).data || [],
    enabled: !!user,
  });

  const generate = async (p: AffProduct) => {
    setBusy(p.id);
    try {
      const res = await apiClient.post<{ data: { id: string; code: string } }>("/affiliate/links", { product_id: p.id });
      const link = res.data;
      qc.setQueryData<AffProduct[]>(["affiliate-products", user?.id, sort], (old = []) =>
        old.map((x) => (x.id === p.id ? { ...x, my_link: { id: link.id, code: link.code } } : x)));
      qc.invalidateQueries({ queryKey: ["affiliate-summary"] });
      qc.invalidateQueries({ queryKey: ["affiliate-links"] });
      await copyLink(link.code);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not generate link");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="min-h-screen bg-background pb-28">
      <div className="mx-auto max-w-2xl">
        <AffHeader />
        <div className="px-4 pt-0.5">
          <h1 className="tg-title">Promote &amp; Earn</h1>
          <p className="mt-1 text-[15px] text-muted-foreground">Promote products on your social media and earn per click and per view.</p>
        </div>

        <div className="mx-4 mt-4 rounded-[20px] bg-navy p-4 text-white">
          <div className="flex items-start justify-between">
            <div>
              <div className="text-[12px] font-semibold text-white/70">Earned this month</div>
              <div className="mt-0.5 text-[30px] font-bold tracking-tight">UGX {fmt(summary?.earned_month)}</div>
            </div>
            <Link to="/affiliate/payouts" className="flex h-[34px] items-center rounded-full bg-white px-3.5 text-[14px] font-semibold text-navy">Withdraw</Link>
          </div>
          <div className="mt-3.5 grid grid-cols-3 gap-2">
            {[
              { icon: <MousePointer2 className="h-3 w-3" />, label: "Clicks", value: compact(summary?.clicks_total ?? 0) },
              { icon: <Eye className="h-3 w-3" />, label: "Views", value: compact(summary?.views_verified ?? 0) },
              { icon: <Link2 className="h-3 w-3" />, label: "Links", value: `${summary?.links_active ?? 0} active` },
            ].map((s) => (
              <div key={s.label} className="rounded-xl bg-white/10 p-2.5">
                <div className="flex items-center gap-1 text-[11px] text-white/70">{s.icon}{s.label}</div>
                <div className="mt-0.5 text-[17px] font-bold">{s.value}</div>
              </div>
            ))}
          </div>
        </div>

        <AffTabs current="products" />

        <div className="flex items-center justify-between px-4 pb-2.5 pt-4">
          <h2 className="tg-h2 text-[20px]">Products to promote</h2>
          <label className="relative flex h-8 items-center rounded-full bg-white pl-3 pr-7 text-[13px] font-semibold text-navy shadow-[0_0_0_0.5px_rgba(60,60,67,0.18)]">
            <select value={sort} onChange={(e) => setSort(e.target.value as "pay" | "recent")}
              className="appearance-none bg-transparent outline-none" aria-label="Sort products">
              <option value="pay">Highest pay</option>
              <option value="recent">Newest</option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 h-3.5 w-3.5" />
          </label>
        </div>

        <div className="flex flex-col gap-3 px-4">
          {isLoading && [0, 1, 2].map((i) => <SkeletonBlock key={i} className="h-36" />)}
          {error && <EmptyCard title="Promote & Earn isn’t available yet" sub={error instanceof Error ? error.message : "Please try again later."} />}
          {!isLoading && !error && products.length === 0 && (
            <EmptyCard title="No products to promote right now" sub="New products from providers will show up here." />
          )}
          {products.map((p) => (
            <div key={p.id} className="tg-card p-3">
              <div className="flex gap-3">
                {p.image_url ? (
                  <img src={p.image_url} alt="" className="h-[72px] w-[72px] shrink-0 rounded-xl object-cover" />
                ) : (
                  <div className="grid h-[72px] w-[72px] shrink-0 place-items-center rounded-xl bg-orange-soft text-orange-ink"><ShoppingBag className="h-6 w-6" /></div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[16px] font-semibold tracking-tight">{p.title}</div>
                  <div className="flex items-center gap-1 text-[13px] text-muted-foreground">
                    <span className="truncate">{p.owner_name}</span>
                    {p.owner_verified && <CheckCircle2 className="h-[13px] w-[13px] shrink-0 text-green" />}
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {p.cpc_ugx > 0 && <span className="rounded-xl bg-orange-soft px-2.5 py-1 text-[12px] font-bold text-[#9A3412]">UGX {fmt(p.cpc_ugx)} / click</span>}
                    {p.cpv_ugx > 0 && <span className="rounded-xl bg-[#EEF2F8] px-2.5 py-1 text-[12px] font-bold text-navy">UGX {fmt(p.cpv_ugx)} / view</span>}
                  </div>
                </div>
              </div>
              {p.my_link ? (
                <div className="mt-3 flex items-center gap-2 rounded-xl bg-green-soft py-2 pl-3 pr-2">
                  <Link2 className="h-4 w-4 shrink-0 text-[#166534]" />
                  <span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-[#166534]">{displayUrl(p.my_link.code)}</span>
                  <button type="button" aria-label="Copy link" onClick={() => copyLink(p.my_link!.code)}
                    className="grid h-[34px] w-[34px] place-items-center rounded-[10px] bg-white text-[#166534]"><Copy className="h-4 w-4" /></button>
                  <button type="button" aria-label="View link stats" onClick={() => nav({ to: "/affiliate/links/$id", params: { id: p.my_link!.id } })}
                    className="grid h-[34px] w-[34px] place-items-center rounded-[10px] bg-white text-[#166534]"><ChevronRight className="h-4 w-4" /></button>
                </div>
              ) : (
                <div className="mt-3 flex items-center justify-between gap-3">
                  <span className="text-[13px] text-muted-foreground">Budget left: UGX {fmt(p.budget_left_ugx)}</span>
                  {p.is_mine ? (
                    <span className="text-[13px] font-semibold text-muted-foreground">Your product</span>
                  ) : (
                    <button type="button" disabled={busy === p.id} onClick={() => generate(p)}
                      className="tg-btn h-[38px] rounded-full px-3.5 text-[14px] disabled:opacity-60">
                      {busy === p.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}Generate link
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}

          <Link to="/affiliate/sell" className="tg-card tg-row bg-[#FFF8F3] p-3.5 shadow-[inset_0_0_0_1px_rgba(194,65,12,0.25)]">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-orange text-white"><ShoppingBag className="h-5 w-5" /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold text-navy">Have a product to promote?</span>
              <span className="block text-[13px] text-muted-foreground">Set your pay per click and view, and promoters share it.</span>
            </span>
            <ChevronRight className="h-[18px] w-[18px] text-orange-ink" />
          </Link>
        </div>
      </div>
    </div>
  );
}
