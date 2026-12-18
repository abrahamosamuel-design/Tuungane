import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Plus } from "lucide-react";
import { apiClient } from "@/lib/api";
import { useAuth } from "@/hooks/use-auth";
import { BackBar, EmptyCard, SkeletonBlock } from "@/components/tg";
import { Cover } from "@/components/promote/shared";
import { campaignStatus as statusPill, fmtDay, peKeys, ugx, type PeProviderCampaign } from "@/lib/promote";

export const Route = createFileRoute("/_authenticated/promote/manage/")({
  staticData: { hideHeaderOnMobile: true, hideBottomNavOnMobile: true },
  head: () => ({ meta: [{ title: "Your campaigns — Tuungane" }] }),
  component: ManageList,
});

function ManageList() {
  const { user } = useAuth();
  const { data, isLoading } = useQuery({
    queryKey: peKeys.provider(user?.id),
    queryFn: async () => (await apiClient<{ data: PeProviderCampaign[] }>("/promote/provider/campaigns")).data || [],
    enabled: !!user,
  });
  return (
    <div className="min-h-screen bg-background pb-10">
      <div className="mx-auto max-w-2xl">
        <BackBar to="/promote" label="Promote & Earn" right={<Link to="/promote/new" className="flex h-9 items-center gap-1 rounded-full bg-orange-ink px-3.5 text-[14px] font-semibold text-white"><Plus className="h-4 w-4" />New</Link>} />
        <div className="px-4 pt-0.5"><h1 className="tg-title">Your campaigns</h1></div>
        <div className="flex flex-col gap-3 px-4 pt-4">
          {isLoading ? <SkeletonBlock className="h-24" /> : data?.length ? data.map((c) => {
            const p = statusPill(c);
            const n = typeof c.enquiries === "number" ? c.enquiries : 0;
            return (
              <Link key={c.id} to="/promote/manage/$id" params={{ id: c.id }} className="tg-card flex items-center gap-3 p-3">
                <Cover src={c.cover_url} className="h-14 w-14 shrink-0 rounded-xl" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[16px] font-semibold">{c.title}</span>
                  <span className="block text-[13px] text-muted-foreground">
                    {c.status === "pending_payment" ? `${ugx(c.budget_ugx)} · ref ${c.payment_reference}` : `${n} enquiries · ${c.customers ?? 0} customers · ends ${fmtDay(c.ends_at)}`}
                  </span>
                  <span className={`mt-1 inline-block rounded-xl px-2.5 py-0.5 text-[12px] font-bold ${p.cls}`}>{p.t}</span>
                </span>
                <ChevronRight className="h-[18px] w-[18px] text-[#A1A1AA]" />
              </Link>
            );
          }) : (
            <EmptyCard title="No campaigns yet" sub="Start one and let promoters bring you enquiries." action={<Link to="/promote/new" className="tg-btn h-10 px-4 text-[15px]">Start a campaign</Link>} />
          )}
        </div>
      </div>
    </div>
  );
}
