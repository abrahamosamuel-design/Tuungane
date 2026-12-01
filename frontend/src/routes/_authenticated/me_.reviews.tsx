import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { CheckCircle2, MessageSquare, Flag, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { apiClient } from "@/lib/api";
import { useAuth } from "@/hooks/use-auth";
import { Avatar, BackBar, EmptyCard, GroupList, SkeletonBlock } from "@/components/tg";

export const Route = createFileRoute("/_authenticated/me_/reviews")({
  staticData: { hideHeaderOnMobile: true, hideBottomNavOnMobile: true },
  head: () => ({ meta: [{ title: "Reviews — Tuungane" }] }),
  component: MyReviewsPage,
});

type Review = {
  source: "review" | "feedback";
  id: string;
  rating: number;
  text: string;
  service: string | null;
  created_at: string;
  verified_job?: boolean;
  author: { full_name: string | null; avatar_url: string | null } | null;
  reply: { text: string; created_at: string } | null;
};
type Endorsement = { id: string; message: string; service: string; author: { full_name: string | null; avatar_url: string | null } | null };

const FILTERS = [
  { key: "all", label: "All" },
  { key: "5", label: "5 stars" },
  { key: "low", label: "3 stars & below" },
  { key: "reply", label: "Needs reply" },
] as const;

const stars = (n: number) => "★★★★★".slice(0, Math.round(n)) + "☆☆☆☆☆".slice(0, 5 - Math.round(n));

function MyReviewsPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["key"]>("all");
  const [replying, setReplying] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [posting, setPosting] = useState(false);
  const key = ["my-reviews", user?.id];

  const { data, isLoading, error } = useQuery({
    queryKey: key,
    queryFn: async () => (await apiClient<{ data: { reviews: Review[]; endorsements: Endorsement[] } }>("/provider-reviews/me")).data,
    enabled: !!user,
  });
  const reviews = data?.reviews ?? [];
  const endorsements = data?.endorsements ?? [];
  const total = reviews.length;
  const avg = total ? reviews.reduce((s, r) => s + (r.rating || 0), 0) / total : 0;
  const bars = [5, 4, 3, 2, 1].map((star) => {
    const n = reviews.filter((r) => Math.round(r.rating) === star).length;
    return { star, n, w: total ? `${(n / total) * 100}%` : "0%" };
  });

  const shown = reviews.filter((r) =>
    filter === "all" ? true : filter === "5" ? Math.round(r.rating) === 5 : filter === "low" ? r.rating <= 3 : !r.reply);

  const rkey = (r: Review) => `${r.source}:${r.id}`;

  const postReply = async (r: Review) => {
    const text = draft.trim();
    if (!text) return;
    setPosting(true);
    try {
      await apiClient.put(`/provider-reviews/${r.source}/${r.id}/reply`, { text });
      qc.setQueryData(key, (old: typeof data) =>
        old ? { ...old, reviews: old.reviews.map((x) => (rkey(x) === rkey(r) ? { ...x, reply: { text, created_at: new Date().toISOString() } } : x)) } : old);
      setReplying(null);
      setDraft("");
      toast.success("Reply posted");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not post reply");
    } finally {
      setPosting(false);
    }
  };

  const report = async (r: Review) => {
    const reason = window.prompt("Why are you reporting this review?");
    if (!reason?.trim()) return;
    try {
      await apiClient.post("/social/reports", { target_type: r.source === "review" ? "review" : "service_feedback", target_id: r.id, reason: reason.trim() });
      toast.success("Thanks — our team will take a look");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not send report");
    }
  };

  return (
    <div className="min-h-screen bg-background pb-16">
      <div className="mx-auto max-w-2xl">
        <BackBar to={user ? `/u/${user.id}` : "/"} label="Profile" />
        <div className="px-4 pt-0.5"><h1 className="tg-title">Reviews</h1></div>

        {isLoading ? (
          <div className="p-4"><SkeletonBlock className="h-32" /></div>
        ) : error ? (
          <div className="p-4"><EmptyCard title="Couldn’t load reviews" sub={error instanceof Error ? error.message : "Please try again."} /></div>
        ) : (
          <>
            <div className="tg-card mx-4 mt-4 flex items-center gap-[18px] p-4">
              <div className="shrink-0 text-center">
                <div className="text-[44px] font-bold leading-none tracking-tight text-navy">{total ? avg.toFixed(1) : "—"}</div>
                <div className="mt-1 text-[15px] tracking-[1px] text-orange">{stars(avg)}</div>
                <div className="mt-0.5 text-[12px] text-muted-foreground">{total} review{total === 1 ? "" : "s"}</div>
              </div>
              <div className="flex flex-1 flex-col gap-[5px]">
                {bars.map((b) => (
                  <div key={b.star} className="flex items-center gap-2 text-[12px] text-muted-foreground">
                    <span className="w-2.5">{b.star}</span>
                    <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#EFEFF4]">
                      <span className="block h-full rounded-full bg-orange" style={{ width: b.w }} />
                    </span>
                    <span className="w-[18px] text-right">{b.n}</span>
                  </div>
                ))}
              </div>
            </div>

            <div role="tablist" className="scrollbar-none flex gap-2 overflow-x-auto px-4 pt-4">
              {FILTERS.map((f) => (
                <button key={f.key} role="tab" aria-selected={filter === f.key} data-active={filter === f.key}
                  onClick={() => setFilter(f.key)} className="tg-chip shrink-0">{f.label}</button>
              ))}
            </div>

            <div className="flex flex-col gap-3 p-4">
              {shown.length === 0 && (
                <EmptyCard title={total ? "No reviews match" : "No reviews yet"}
                  sub={total ? "Try another filter." : "Reviews from customers you’ve worked with will show up here."} />
              )}
              {shown.map((r) => {
                const name = r.author?.full_name || "Customer";
                const isReplying = replying === rkey(r);
                return (
                  <div key={rkey(r)} className="tg-card flex flex-col gap-2 p-3.5">
                    <div className="flex items-center gap-2.5">
                      <Avatar name={name} src={r.author?.avatar_url} size={38} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[15px] font-semibold">{name}</div>
                        <div className="truncate text-[12px] text-muted-foreground">
                          {[r.service, new Date(r.created_at).toLocaleDateString("en-UG", { day: "numeric", month: "short", year: "numeric" })].filter(Boolean).join(" · ")}
                        </div>
                      </div>
                      <span className="text-[13px] tracking-[1px] text-orange">{stars(r.rating)}</span>
                    </div>
                    {r.verified_job && (
                      <span className="inline-flex items-center gap-1 self-start rounded-xl bg-green-soft px-2 py-0.5 text-[11px] font-bold text-[#166534]">
                        <CheckCircle2 className="h-[11px] w-[11px]" />Verified Tuungane job
                      </span>
                    )}
                    {r.text && <p className="text-[15px] leading-relaxed">{r.text}</p>}
                    {r.reply && !isReplying && (
                      <div className="rounded-xl bg-background px-3 py-2.5 text-[14px] leading-snug">
                        <span className="font-bold text-navy">Your reply · </span>{r.reply.text}
                      </div>
                    )}
                    {isReplying ? (
                      <>
                        <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={3} maxLength={1000} autoFocus
                          placeholder="Thank the customer or respond publicly…" className="tg-input-soft resize-none" />
                        <div className="flex justify-end gap-2">
                          <button type="button" onClick={() => { setReplying(null); setDraft(""); }} className="tg-btn-2 h-[38px] px-3.5 text-[14px]">Cancel</button>
                          <button type="button" disabled={posting || !draft.trim()} onClick={() => postReply(r)} className="tg-btn h-[38px] px-4 text-[14px] disabled:opacity-50">
                            {posting && <Loader2 className="h-4 w-4 animate-spin" />}Post reply
                          </button>
                        </div>
                      </>
                    ) : (
                      <div className="flex items-center justify-between">
                        <button type="button" onClick={() => { setReplying(rkey(r)); setDraft(r.reply?.text ?? ""); }}
                          className="flex h-[34px] items-center gap-1.5 text-[14px] font-semibold text-orange-ink">
                          <MessageSquare className="h-4 w-4" />{r.reply ? "Edit reply" : "Reply"}
                        </button>
                        <button type="button" onClick={() => report(r)} className="flex h-[34px] items-center gap-1 text-[13px] text-muted-foreground">
                          <Flag className="h-3.5 w-3.5" />Report
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {endorsements.length > 0 && (
              <>
                <div className="flex items-baseline justify-between px-4 pb-2 pt-1">
                  <h2 className="tg-h2 text-[20px]">Endorsements</h2>
                  <span className="text-[13px] text-muted-foreground">From people you’ve worked with</span>
                </div>
                <GroupList className="mx-4">
                  {endorsements.map((e) => (
                    <div key={e.id} className="tg-row">
                      <Avatar name={e.author?.full_name || "Member"} src={e.author?.avatar_url} size={34} />
                      <div className="min-w-0 flex-1">
                        <div className="text-[14px] font-semibold">{e.author?.full_name || "Member"}</div>
                        <div className="text-[13px] text-muted-foreground">“{e.message}”</div>
                      </div>
                    </div>
                  ))}
                </GroupList>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
