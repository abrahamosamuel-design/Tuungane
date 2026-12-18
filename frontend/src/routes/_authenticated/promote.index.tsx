import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ChevronDown, ChevronRight, Copy, Info, MapPin, Megaphone } from "lucide-react";
import { toast } from "sonner";
import { apiClient } from "@/lib/api";
import { useAuth } from "@/hooks/use-auth";
import { useUserLocation } from "@/hooks/use-user-location";
import { BackBar, EmptyCard, SkeletonBlock } from "@/components/tg";
import { CampaignCard, Cover, PromoteTabs, WalletCard, WhatsAppIcon } from "@/components/promote/shared";
import { copyText, fmtCr, linkUrl, peKeys, rejectReason, suggestedMessage, whatsappHref, type PeCampaign, type PeLeaderboard, type PeMine, type PeProviderCampaign } from "@/lib/promote";

export const Route = createFileRoute("/_authenticated/promote/")({
  validateSearch: (s: Record<string, unknown>): { tab?: "mine" } => (s.tab === "mine" ? { tab: "mine" } : {}),
  staticData: { hideHeaderOnMobile: true, hideBottomNavOnMobile: true },
  head: () => ({ meta: [{ title: "Promote & Earn — Tuungane" }] }),
  component: PromotePage,
});

function PromotePage() {
  const { user } = useAuth();
  const { tab } = Route.useSearch();
  return (
    <div className="min-h-screen bg-background pb-10">
      <div className="mx-auto max-w-2xl">
        <BackBar to={user ? `/u/${user.id}` : "/"} label="Profile"
          right={<Link to="/promote/c/$id" params={{ id: "how" }} className="flex h-11 items-center px-1 text-[17px] text-orange-ink">How it works</Link>} />
        <div className="px-4 pt-0.5">
          <h1 className="tg-title">Promote &amp; Earn</h1>
          {tab !== "mine" ? <p className="mt-1.5 text-[15px] leading-snug text-muted-foreground">Share services you trust. Earn credits when people you send get in touch.</p> : null}
        </div>
        <WalletCard />
        <PromoteTabs active={tab === "mine" ? "mine" : "campaigns"} />
        {tab === "mine" ? <MyCampaigns /> : <Campaigns />}
      </div>
    </div>
  );
}

function Campaigns() {
  const { user, isAdmin } = useAuth();
  const { location } = useUserLocation();
  const town = location?.town || location?.area || location?.district || "";
  const [nearMe, setNearMe] = useState(true);
  const [sort, setSort] = useState<"reward" | "ending">("reward");
  const area = nearMe ? town : "";

  const { data: campaigns, isLoading } = useQuery({
    queryKey: peKeys.campaigns(user?.id, area, sort),
    queryFn: async () => (await apiClient<{ data: PeCampaign[] }>(`/promote/campaigns?sort=${sort}${area ? `&area=${encodeURIComponent(area)}` : ""}`)).data || [],
    enabled: !!user,
  });
  const { data: board } = useQuery({
    queryKey: peKeys.leaderboard(user?.id, "area"),
    queryFn: async () => (await apiClient<{ data: PeLeaderboard }>("/promote/leaderboard?scope=area")).data,
    enabled: !!user,
  });
  const { data: own } = useQuery({
    queryKey: peKeys.provider(user?.id),
    queryFn: async () => (await apiClient<{ data: PeProviderCampaign[] }>("/promote/provider/campaigns")).data || [],
    enabled: !!user,
  });

  const chip = "flex h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-white px-3.5 text-[14px] font-semibold shadow-[0_0_0_0.5px_rgba(60,60,67,0.18)]";
  return (
    <>
      {board?.me && board.me.credits > 0 ? (
        <Link to="/promote/leaderboard" className="tg-card mx-4 mt-3.5 flex items-center gap-3 px-3.5 py-3">
          <span className="grid h-9 w-9 place-items-center rounded-[10px] bg-[#FFF7E6] text-[18px]" aria-hidden>🏆</span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold">You’re #{board.me.rank}{board.area ? ` in ${board.area}` : ""} this month</span>
            <span className="block text-[13px] text-muted-foreground">{board.behind_next > 0 ? `${fmtCr(board.behind_next)} credits behind #${board.me.rank - 1} · ` : ""}see top promoters</span>
          </span>
          <ChevronRight className="h-[18px] w-[18px] text-[#A1A1AA]" />
        </Link>
      ) : (
        <Link to="/promote/leaderboard" className="mx-4 mt-3 flex items-center gap-1 text-[14px] font-semibold text-orange-ink">See top promoters <ChevronRight className="h-4 w-4" /></Link>
      )}

      <div className="scrollbar-none flex gap-2 overflow-x-auto px-4 pt-3">
        {town ? (
          <button type="button" onClick={() => setNearMe((v) => !v)} aria-pressed={nearMe} className={`${chip} ${nearMe ? "!bg-navy text-white !shadow-none" : ""}`}>
            <MapPin className={`h-3.5 w-3.5 ${nearMe ? "" : "text-orange-ink"}`} />{town}
          </button>
        ) : null}
        <button type="button" onClick={() => setNearMe(false)} aria-pressed={!nearMe} className={`${chip} ${!nearMe ? "!bg-navy text-white !shadow-none" : ""}`}>All areas</button>
        <button type="button" onClick={() => setSort((s) => (s === "reward" ? "ending" : "reward"))} className={chip}>
          {sort === "reward" ? "Highest reward" : "Ending soon"}<ChevronDown className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="flex flex-col gap-3 px-4 pt-3.5">
        {isLoading ? (
          [0, 1].map((i) => <SkeletonBlock key={i} className="h-[150px]" />)
        ) : campaigns?.length ? (
          campaigns.map((c) => <CampaignCard key={c.id} c={c} />)
        ) : (
          <EmptyCard title={nearMe && town ? `No campaigns in ${town} yet` : "No campaigns running right now"}
            sub="New campaigns appear here as providers start them."
            action={nearMe && town ? <button type="button" onClick={() => setNearMe(false)} className="tg-btn h-10 px-4 text-[15px]">See all areas</button> : undefined} />
        )}

        {own?.length ? (
          <Link to="/promote/manage" className="tg-card flex items-center gap-3 p-3.5">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-navy text-white"><Megaphone className="h-5 w-5" /></span>
            <span className="flex-1">
              <span className="block text-[15px] font-semibold text-navy">Your campaigns</span>
              <span className="block text-[13px] text-muted-foreground">{own.filter((c) => c.status === "active").length} running · see enquiries and results</span>
            </span>
            <ChevronRight className="h-[18px] w-[18px] text-[#A1A1AA]" />
          </Link>
        ) : null}
        <Link to="/promote/new" className="tg-card flex items-center gap-3 bg-[#FFF8F3] p-3.5 shadow-[inset_0_0_0_1px_rgba(194,65,12,0.25)]">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-orange text-white"><Megaphone className="h-5 w-5" /></span>
          <span className="flex-1">
            <span className="block text-[15px] font-semibold text-navy">Want more customers?</span>
            <span className="block text-[13px] text-muted-foreground">Start a campaign and let promoters bring you enquiries.</span>
          </span>
          <ChevronRight className="h-[18px] w-[18px] text-orange-ink" />
        </Link>
        {isAdmin ? <Link to="/promote/admin" className="py-2 text-center text-[14px] font-semibold text-orange-ink">Promote &amp; Earn admin</Link> : null}
      </div>
    </>
  );
}

function MyCampaigns() {
  const { user } = useAuth();
  const [ended, setEnded] = useState(false);
  const { data, isLoading } = useQuery({
    queryKey: peKeys.mine(user?.id),
    queryFn: async () => (await apiClient<{ data: PeMine[] }>("/promote/mine")).data || [],
    enabled: !!user,
  });
  const active = (data || []).filter((c) => c.status === "active" || c.status === "paused");
  const done = (data || []).filter((c) => !(c.status === "active" || c.status === "paused"));
  const list = ended ? done : active;
  const seg = (on: boolean) => `h-10 flex-1 rounded-[10px] text-[15px] font-semibold ${on ? "bg-white shadow-[0_1px_3px_rgba(0,0,0,0.12)]" : ""}`;

  return (
    <>
      <div className="mx-4 mt-3.5 flex gap-1.5 rounded-xl bg-[rgba(118,118,128,0.12)] p-[3px]">
        <button type="button" className={seg(!ended)} onClick={() => setEnded(false)}>Active ({active.length})</button>
        <button type="button" className={seg(ended)} onClick={() => setEnded(true)}>Ended ({done.length})</button>
      </div>
      <div className="flex flex-col gap-3 px-4 pt-3.5">
        {isLoading ? (
          <SkeletonBlock className="h-[160px]" />
        ) : list.length ? (
          list.map((c) => <MineCard key={c.id} c={c} />)
        ) : (
          <EmptyCard title={ended ? "No ended campaigns" : "You haven’t joined a campaign yet"}
            sub={ended ? undefined : "Join one to get your link, then share it."}
            action={ended ? undefined : <Link to="/promote" className="tg-btn h-10 px-4 text-[15px]">Find campaigns</Link>} />
        )}
      </div>
    </>
  );
}

function MineCard({ c }: { c: PeMine }) {
  const url = c.my_link ? linkUrl(c.my_link.code) : "";
  const status = c.status === "active" ? { t: "Active", cls: "bg-[#EAF6EE] text-[#166534]" }
    : c.status === "paused" ? { t: "Paused", cls: "bg-[#EEF2F8] text-navy" }
      : c.end_reason === "budget" ? { t: "Budget used up", cls: "bg-[#FFF7E6] text-[#92400E]" }
        : { t: "Ended", cls: "bg-[#EEF2F8] text-navy" };
  const stat = (v: number | string, l: string) => (
    <div className="flex-1 text-center"><div className="text-[18px] font-bold text-navy">{v}</div><div className="text-[11px] text-muted-foreground">{l}</div></div>
  );
  return (
    <div className="tg-card p-3">
      <Link to="/promote/c/$id" params={{ id: c.id }} className="flex items-center gap-3">
        <Cover src={c.cover_url} className="h-[52px] w-[52px] shrink-0 rounded-xl" />
        <span className="min-w-0 flex-1"><span className="block truncate text-[16px] font-semibold">{c.title}</span><span className="block text-[13px] text-muted-foreground">{c.provider.name}</span></span>
        <span className={`rounded-xl px-2.5 py-1 text-[12px] font-bold ${status.cls}`}>{status.t}</span>
      </Link>
      <div className="mt-3 flex rounded-xl bg-[#F7F7FA] py-2.5">
        {stat(c.stats.visits, "Link visits")}{stat(c.stats.enquiries, "Enquiries")}{stat(c.stats.customers, "Customers")}{stat(fmtCr(c.stats.earned), "Credits earned")}
      </div>
      {c.last_rejection ? (
        <div className="mt-2.5 flex items-start gap-2 rounded-xl bg-[#FDECEC] px-3 py-2.5 text-[13px] leading-snug text-[#7F1D1D]">
          <Info className="mt-px h-4 w-4 shrink-0 text-[#B91C1C]" />
          <span><b>{c.stats.not_approved} enquir{c.stats.not_approved === 1 ? "y" : "ies"} not approved:</b> {rejectReason(c.last_rejection.reason)}. <a href="mailto:support@tuungane.com?subject=Promote%20%26%20Earn%20review" className="font-semibold text-[#B91C1C]">Ask for a review</a></span>
        </div>
      ) : null}
      {c.status === "active" && c.my_link ? (
        <div className="mt-2.5 flex gap-2">
          <button type="button" onClick={async () => { if (await copyText(url)) toast.success("Link copied"); }} className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[rgba(11,31,58,0.07)] text-[14px] font-semibold text-navy"><Copy className="h-4 w-4" />Copy link</button>
          <a href={whatsappHref(suggestedMessage(c, url))} target="_blank" rel="noreferrer" className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#E7F8EE] text-[14px] font-semibold text-[#128C4B]"><WhatsAppIcon className="h-4 w-4" />WhatsApp</a>
        </div>
      ) : null}
    </div>
  );
}
