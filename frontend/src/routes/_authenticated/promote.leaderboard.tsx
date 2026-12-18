import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { MapPin, ShieldCheck } from "lucide-react";
import { apiClient } from "@/lib/api";
import { useAuth } from "@/hooks/use-auth";
import { BackBar, EmptyCard, SkeletonBlock } from "@/components/tg";
import { Initials } from "@/components/promote/shared";
import { fmtCr, peKeys, plural, type PeLeaderboard } from "@/lib/promote";

export const Route = createFileRoute("/_authenticated/promote/leaderboard")({
  staticData: { hideHeaderOnMobile: true, hideBottomNavOnMobile: true },
  head: () => ({ meta: [{ title: "Top promoters — Tuungane" }] }),
  component: LeaderboardPage,
});

const MEDAL = ["🥇", "🥈", "🥉"];

function LeaderboardPage() {
  const { user } = useAuth();
  const [scope, setScope] = useState<"area" | "all">("area");
  const { data, isLoading } = useQuery({
    queryKey: peKeys.leaderboard(user?.id, scope),
    queryFn: async () => (await apiClient<{ data: PeLeaderboard }>(`/promote/leaderboard?scope=${scope}`)).data,
    enabled: !!user,
  });
  const rows = data?.top ?? [];
  const meOutside = data?.me && !rows.some((r) => r.me) ? data.me : null;
  const chip = (on: boolean) => `flex h-9 items-center gap-1 rounded-full px-3.5 text-[14px] font-semibold ${on ? "bg-navy text-white" : "bg-white shadow-[0_0_0_0.5px_rgba(60,60,67,0.18)]"}`;

  return (
    <div className="min-h-screen bg-background pb-10">
      <div className="mx-auto max-w-2xl">
        <BackBar to="/promote" label="Promote & Earn" />
        <div className="px-4 pt-0.5">
          <h1 className="tg-title">Top promoters</h1>
          <p className="mt-1.5 text-[15px] text-muted-foreground">Credits earned this month. Resets on the 1st.</p>
        </div>
        <div className="flex gap-2 px-4 pt-3.5">
          <button type="button" className={chip(scope === "area")} onClick={() => setScope("area")}><MapPin className="h-3.5 w-3.5" />{data?.area || "Your area"}</button>
          <button type="button" className={chip(scope === "all")} onClick={() => setScope("all")}>All Uganda</button>
        </div>

        {isLoading ? <div className="px-4 pt-3.5"><SkeletonBlock className="h-[300px]" /></div> : rows.length ? (
          <div className="tg-card mx-4 mt-3.5 overflow-hidden">
            {[...rows, ...(meOutside ? [meOutside] : [])].map((r, i) => (
              <div key={r.id}>
                {i ? <div className="ml-[88px] h-[0.5px] bg-[rgba(60,60,67,0.16)]" /> : null}
                <div className={`flex items-center gap-3 px-3.5 py-[11px] ${r.me ? "bg-[#FFF8F3]" : ""}`}>
                  <span className={`w-6 text-center font-bold text-muted-foreground ${r.rank <= 3 ? "text-[18px]" : "text-[14px]"}`}>{r.rank <= 3 ? MEDAL[r.rank - 1] : r.rank}</span>
                  <Initials name={r.name === "You" ? "You" : r.name} src={r.avatar_url} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold">{r.name}</span>
                    <span className="block text-[13px] text-muted-foreground">{[r.area, plural(r.customers, "customer")].filter(Boolean).join(" · ")}</span>
                  </span>
                  <span className={`text-[15px] font-bold ${r.me ? "text-orange-ink" : "text-navy"}`}>{fmtCr(r.credits)} cr</span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="mx-4 mt-3.5"><EmptyCard title="No rankings yet this month" sub="Be the first — join a campaign and share your link." action={<Link to="/promote" className="tg-btn h-10 px-4 text-[15px]">Find campaigns</Link>} /></div>
        )}

        {data?.level ? (
          <>
            <div className="px-4 pb-2.5 pt-[22px]"><h2 className="tg-h2">Your level</h2></div>
            <div className="tg-card mx-4 p-3.5">
              <div className="flex items-center gap-3">
                <span className="grid h-11 w-11 place-items-center rounded-[14px] bg-[#EEF2F8] text-navy"><ShieldCheck className="h-6 w-6" /></span>
                <span className="flex-1">
                  <span className="block text-[16px] font-bold text-navy">{data.level.name}</span>
                  <span className="block text-[13px] text-muted-foreground">{data.level.next ? `${plural(data.level.need, "more customer")} to reach ${data.level.next}` : "The highest level — well done"}</span>
                </span>
              </div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#EEF0F3]"><div className="h-full rounded-full bg-navy" style={{ width: `${Math.round(Math.min(1, data.level.progress) * 100)}%` }} /></div>
              <div className="mt-2 text-[13px] leading-relaxed text-muted-foreground">Levels count customers confirmed by providers. Trusted promoters need 3, top promoters 10.</div>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
