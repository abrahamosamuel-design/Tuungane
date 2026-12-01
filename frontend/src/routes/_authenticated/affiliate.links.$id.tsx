import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Share, Link2, Copy, MousePointer2, Eye, Wallet, Upload, Loader2, ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import { apiClient } from "@/lib/api";
import { useAuth } from "@/hooks/use-auth";
import { EmptyCard, GroupList, Pill, SkeletonBlock, StatTile } from "@/components/tg";
import { AffHeader, type AffLink, compact, copyLink, displayUrl, fmt, platformStyle, shareLink } from "@/components/affiliate/shared";

export const Route = createFileRoute("/_authenticated/affiliate/links/$id")({
  staticData: { hideHeaderOnMobile: true, hideBottomNavOnMobile: true },
  head: () => ({ meta: [{ title: "Affiliate link — Tuungane" }] }),
  component: LinkDetailPage,
});

type Post = { id: string; platform: string; url: string; reported_views: number; verified_views: number; status: "checking" | "verified" | "rejected"; admin_note: string | null };
type Detail = AffLink & { posts: Post[]; daily: { date: string; clicks: number }[] };

function LinkDetailPage() {
  const { id } = Route.useParams();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [url, setUrl] = useState("");
  const [views, setViews] = useState("");
  const [adding, setAdding] = useState(false);
  const key = ["affiliate-link", id, user?.id];

  const { data, isLoading, error } = useQuery({
    queryKey: key,
    queryFn: async () => (await apiClient<{ data: Detail }>(`/affiliate/links/${id}`)).data,
    enabled: !!user,
  });

  const addPost = async () => {
    if (!url.trim()) return;
    setAdding(true);
    try {
      await apiClient.post(`/affiliate/links/${id}/posts`, { url: url.trim(), reported_views: Number(views) || 0 });
      setUrl(""); setViews("");
      toast.success("Post added — we’ll check its views");
      qc.invalidateQueries({ queryKey: key });
      qc.invalidateQueries({ queryKey: ["affiliate-summary"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not add post");
    } finally {
      setAdding(false);
    }
  };

  if (isLoading) return <div className="mx-auto max-w-2xl space-y-3 p-4"><SkeletonBlock className="h-20" /><SkeletonBlock className="h-40" /></div>;
  if (error || !data) return <div className="mx-auto max-w-2xl p-4"><EmptyCard title="Link not found" sub={error instanceof Error ? error.message : undefined} /></div>;

  const p = data.product;
  const max = Math.max(1, ...data.daily.map((d) => d.clicks));
  const total7 = data.daily.reduce((s, d) => s + d.clicks, 0);

  return (
    <div className="min-h-screen bg-background pb-16">
      <div className="mx-auto max-w-2xl">
        <div className="flex items-center justify-between">
          <AffHeader backTo="/affiliate/links" hideHow />
          <button type="button" className="tg-ibtn mr-2" aria-label="Share link" onClick={() => shareLink(data.code, p?.title ?? "Tuungane")}>
            <Share className="h-[19px] w-[19px]" />
          </button>
        </div>

        <div className="flex items-center gap-3 px-4 pt-1">
          {p?.image_url ? <img src={p.image_url} alt="" className="h-14 w-14 rounded-[14px] object-cover" />
            : <div className="grid h-14 w-14 place-items-center rounded-[14px] bg-orange-soft text-orange-ink"><ShoppingBag className="h-6 w-6" /></div>}
          <div className="min-w-0">
            <h1 className="text-[24px] font-bold leading-tight tracking-tight text-navy">{p?.title}</h1>
            <div className="text-[14px] text-muted-foreground">
              {[p?.owner_name, p?.cpc_ugx ? `UGX ${fmt(p.cpc_ugx)} / click` : null, p?.cpv_ugx ? `UGX ${fmt(p.cpv_ugx)} / view` : null].filter(Boolean).join(" · ")}
            </div>
          </div>
        </div>

        <div className="tg-card mx-4 mt-4 p-3.5">
          <div className="text-[12px] font-bold uppercase tracking-[0.04em] text-muted-foreground">Your tracking link</div>
          <div className="mt-2 flex h-12 items-center gap-2 rounded-xl bg-[rgba(118,118,128,0.1)] pl-3 pr-1.5">
            <Link2 className="h-[17px] w-[17px] text-muted-foreground" />
            <span className="min-w-0 flex-1 truncate text-[15px] font-semibold text-navy">{displayUrl(data.code)}</span>
            <button type="button" onClick={() => copyLink(data.code)} className="tg-btn h-9 rounded-[10px] px-3 text-[14px]">
              <Copy className="h-[15px] w-[15px]" />Copy
            </button>
          </div>
          <div className="mt-2 text-[13px] text-muted-foreground">Every click on this link is counted automatically (once per person per day).</div>
        </div>

        <div className="mx-4 mt-3 grid grid-cols-3 gap-2.5">
          <StatTile icon={<MousePointer2 className="h-[13px] w-[13px]" />} label="Clicks" value={fmt(data.clicks)} />
          <StatTile icon={<Eye className="h-[13px] w-[13px]" />} label="Views" value={compact(data.views_verified)} />
          <StatTile icon={<Wallet className="h-[13px] w-[13px]" />} label="Earned" value={fmt(data.earned_ugx)} tone="green" />
        </div>

        <div className="tg-card mx-4 mt-3 p-3.5">
          <div className="flex items-baseline justify-between">
            <span className="text-[15px] font-semibold">Clicks · last 7 days</span>
            <span className="text-[13px] text-muted-foreground">{total7} total</span>
          </div>
          <div className="mt-3 flex h-[90px] items-end gap-2">
            {data.daily.map((d, i) => {
              const last = i === data.daily.length - 1;
              const day = new Date(`${d.date}T12:00:00Z`).toLocaleDateString("en-UG", { weekday: "narrow" });
              return (
                <div key={d.date} className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={`${d.clicks} clicks`}>
                  <span className={`w-full rounded-t-md rounded-b-sm ${last ? "bg-orange" : "bg-[#FFD9C2]"}`} style={{ height: `${Math.max(4, (d.clicks / max) * 100)}%` }} />
                  <span className={`text-[11px] ${last ? "font-bold text-[#9A3412]" : "text-muted-foreground"}`}>{day}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex items-baseline justify-between px-4 pb-2 pt-5">
          <h2 className="tg-h2 text-[20px]">Social media posts</h2>
          <span className="text-[14px] text-muted-foreground">Views tracked</span>
        </div>
        <div className="tg-card mx-4 flex flex-col gap-2.5 p-3.5">
          <label htmlFor="postlink" className="text-[14px] font-semibold">Add a post link to count its views</label>
          <input id="postlink" value={url} onChange={(e) => setUrl(e.target.value)} inputMode="url"
            placeholder="Paste TikTok, Instagram, Facebook or X link" className="tg-input-soft" />
          <div className="flex gap-2">
            <input value={views} onChange={(e) => setViews(e.target.value.replace(/[^0-9]/g, ""))} inputMode="numeric"
              placeholder="Current views (optional)" className="tg-input-soft min-w-0 flex-1" aria-label="Current views" />
            <button type="button" onClick={addPost} disabled={adding || !url.trim()} aria-label="Submit post link"
              className="tg-btn h-11 w-11 shrink-0 rounded-xl p-0 disabled:opacity-50">
              {adding ? <Loader2 className="h-[19px] w-[19px] animate-spin" /> : <Upload className="h-[19px] w-[19px]" />}
            </button>
          </div>
          <div className="text-[12px] text-muted-foreground">Our team checks each post. You’re paid for verified views only.</div>
        </div>

        {data.posts.length > 0 && (
          <GroupList className="mx-4 mt-2.5">
            {data.posts.map((post) => {
              const ps = platformStyle(post.platform);
              const shown = post.status === "verified" ? post.verified_views : post.reported_views;
              return (
                <a key={post.id} href={post.url} target="_blank" rel="noopener noreferrer" className="tg-row">
                  <span className="grid h-[38px] w-[38px] shrink-0 place-items-center rounded-[10px] text-[12px] font-extrabold text-white" style={{ background: ps.bg }}>{ps.abbr}</span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[15px] font-semibold">{ps.label}</div>
                    <div className="truncate text-[13px] text-muted-foreground">{post.url.replace(/^https?:\/\/(www\.)?/, "")}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-[15px] font-bold text-navy">{compact(shown)} views</div>
                    {post.status === "verified" && <Pill tone="green">Verified</Pill>}
                    {post.status === "checking" && <Pill tone="amber">Checking</Pill>}
                    {post.status === "rejected" && <Pill tone="red">Rejected</Pill>}
                  </div>
                </a>
              );
            })}
          </GroupList>
        )}
      </div>
    </div>
  );
}
