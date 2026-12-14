import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  ChevronLeft, Share2, BadgeCheck, MapPin, Phone, MessageSquare, Star, Briefcase, Users, Loader2,
  ShieldCheck, PenLine, ThumbsUp, ImageIcon, Images,
} from "lucide-react";
import { toast } from "sonner";
import { PostCard, type PostRow } from "@/components/social/PostCard";
import { FollowButton } from "@/components/social/FollowButton";
import { SaveButton } from "@/components/social/SaveButton";
import { Avatar, EmptyCard } from "@/components/tg";
import { useAuth } from "@/hooks/use-auth";
import { useAuthGate } from "@/components/RequireAuthDialog";
import { startDirectConversation } from "@/lib/messaging";

type Person = { full_name: string; avatar_url: string | null } | undefined;

export type PublicService = {
  id: string;
  title: string;
  description?: string | null;
  photos?: string[] | null;
  category_slug?: string | null;
  subcategory?: string | null;
  price_type?: string | null;
  price_fixed_ugx?: number | null;
  price_min_ugx?: number | null;
  price_guidance_ugx?: number | null;
  is_primary?: boolean;
};
export type PublicReview = { id: string; rating: number; text: string; created_at: string; profile?: Person };
export type PublicFeedback = { id: string; rating: number; review_text: string; service_provided: string; created_at: string; would_recommend: boolean; profile?: Person };
export type PublicRec = { id: string; service: string; message: string; rating: number | null; created_at: string; profile?: Person };

type Props = {
  userId: string;
  name: string;
  avatarUrl: string | null;
  coverUrl: string | null;
  headline: string;
  bio: string;
  location: string;
  verified: boolean;
  featured: boolean;
  identityVerified: boolean;
  yearsExperience?: number | null;
  availability?: string | null;
  followers: number;
  jobsDone: number;
  services: PublicService[];
  posts: PostRow[];
  reviews: PublicReview[];
  feedback: PublicFeedback[];
  recs: PublicRec[];
  whatsapp?: string | null;
  isProvider: boolean;
  canReview: boolean;
  calling: boolean;
  previewing: boolean;
  onExitPreview: () => void;
  onCall: (e: React.MouseEvent) => void;
  onRequest: () => void;
  onWriteReview: () => void;
  onRecommend: () => void;
};

type TabKey = "posts" | "services" | "reviews";

const ugx = (n?: number | null) => (n ? `UGX ${Math.round(n).toLocaleString("en-UG")}` : null);
const shortDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
const stars = (n: number) => "★★★★★".slice(0, Math.round(n)) + "☆☆☆☆☆".slice(0, 5 - Math.round(n));

function cleanReviewText(text: string | null | undefined) {
  if (!text) return { text: "", media: [] as string[] };
  const re = /\[MEDIA\](.*?)\[\/MEDIA\]/g;
  const media: string[] = [];
  for (const m of text.matchAll(re)) {
    try { const arr = JSON.parse(m[1]); if (Array.isArray(arr)) media.push(...arr); } catch { /* ignore */ }
  }
  return { text: text.replace(re, "").trim(), media };
}

export function PublicProfileView(p: Props) {
  const nav = useNavigate();
  const { user } = useAuth();
  const { requireAuth } = useAuthGate();
  // Until the visitor picks a tab, open the first one that has something in it (data arrives after mount).
  const [picked, setPicked] = useState<TabKey | null>(null);
  const tab: TabKey = picked ?? (p.posts.length ? "posts" : p.services.length ? "services" : p.reviews.length || p.feedback.length ? "reviews" : "posts");
  const setTab = (t: TabKey) => setPicked(t);
  const [bioOpen, setBioOpen] = useState(false);
  const [followers, setFollowers] = useState(p.followers);
  useEffect(() => { setFollowers(p.followers); }, [p.followers]);
  const [messaging, setMessaging] = useState(false);

  // One merged, newest-first list of every rating this person has received.
  const allReviews = useMemo(() => {
    const a = p.reviews.map((r) => ({ id: `r-${r.id}`, rating: r.rating || 0, ...cleanReviewText(r.text), service: null as string | null, created_at: r.created_at, who: r.profile, verifiedJob: false }));
    const b = p.feedback.map((f) => ({ id: `f-${f.id}`, rating: f.rating || 0, ...cleanReviewText(f.review_text), service: f.service_provided || null, created_at: f.created_at, who: f.profile, verifiedJob: true }));
    return [...a, ...b].sort((x, y) => (x.created_at < y.created_at ? 1 : -1));
  }, [p.reviews, p.feedback]);
  const ratingCount = allReviews.length;
  const avg = ratingCount ? allReviews.reduce((s, r) => s + r.rating, 0) / ratingCount : 0;
  const bars = [5, 4, 3, 2, 1].map((star) => {
    const n = allReviews.filter((r) => Math.round(r.rating) === star).length;
    return { star, n, pct: ratingCount ? (n / ratingCount) * 100 : 0 };
  });
  const gallery = useMemo(() => p.posts.flatMap((post) => post.media_urls || []).filter((u) => !/\.(mp4|mov|webm)(\?|$)/i.test(u)).slice(0, 9), [p.posts]);

  const share = () => {
    const url = typeof window !== "undefined" ? window.location.href : "";
    if (navigator.share) navigator.share({ title: p.name, url }).catch(() => {});
    else { navigator.clipboard.writeText(url); toast.success("Profile link copied"); }
  };

  const message = () =>
    requireAuth(
      async () => {
        if (user?.id === p.userId) { toast.error("This is your own profile."); return; }
        setMessaging(true);
        try {
          const convId = await startDirectConversation(p.userId);
          nav({ to: "/messages/$id", params: { id: convId } });
        } catch (e) {
          toast.error(e instanceof Error ? e.message : "Couldn’t open the conversation");
        } finally {
          setMessaging(false);
        }
      },
      { title: "Sign in to message", message: "Create a free Tuungane account to message this provider.", redirect: `/u/${p.userId}` },
    );

  const waHref = p.whatsapp ? `https://wa.me/${p.whatsapp.replace(/[^0-9]/g, "").replace(/^0/, "256")}` : null;

  const stats = [
    { label: ratingCount ? `${ratingCount} review${ratingCount === 1 ? "" : "s"}` : "No reviews", value: ratingCount ? avg.toFixed(1) : "—", icon: <Star className="h-3.5 w-3.5 fill-orange text-orange" /> },
    { label: "Jobs done", value: String(p.jobsDone), icon: <Briefcase className="h-3.5 w-3.5 text-muted-foreground" /> },
    { label: "Followers", value: String(followers), icon: <Users className="h-3.5 w-3.5 text-muted-foreground" /> },
  ];

  const actions = (
    <div className="flex gap-2">
      {p.isProvider ? (
        <button type="button" onClick={p.onCall} disabled={p.calling} className="tg-btn h-12 flex-1 px-3">
          {p.calling ? <Loader2 className="h-5 w-5 animate-spin" /> : <Phone className="h-5 w-5" />}Call
        </button>
      ) : null}
      {waHref ? (
        <a href={waHref} target="_blank" rel="noopener noreferrer" className="tg-btn h-12 flex-1 bg-green px-3">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.2 2.2 2.2 0 0 0 .1-1.3c0-.1-.2-.2-.4-.3Z" /></svg>
          WhatsApp
        </a>
      ) : null}
      <button type="button" onClick={message} disabled={messaging} aria-label="Message"
        className={`tg-btn-2 h-12 ${p.isProvider || waHref ? "w-12 shrink-0 px-0" : "flex-1"}`}>
        {messaging ? <Loader2 className="h-5 w-5 animate-spin" /> : <MessageSquare className="h-5 w-5" />}
        {p.isProvider || waHref ? null : "Message"}
      </button>
    </div>
  );

  const identity = (
    <div className="tg-card relative overflow-hidden rounded-none lg:rounded-[20px]">
      {/* Cover */}
      <div className="relative h-[150px] w-full overflow-hidden bg-[linear-gradient(135deg,#0B1F3A_0%,#1E3A64_55%,#E8590C_140%)] lg:h-[120px]">
        {p.coverUrl ? <img src={p.coverUrl} alt="" className="h-full w-full object-cover" /> : (
          <div aria-hidden className="absolute -right-10 -top-10 h-48 w-48 rounded-full bg-orange/30 blur-2xl" />
        )}
        <div className="absolute inset-x-3 top-3 flex justify-between lg:hidden">
          <button type="button" onClick={() => (window.history.length > 1 ? window.history.back() : nav({ to: "/" }))} aria-label="Back"
            className="grid h-10 w-10 place-items-center rounded-full bg-black/30 text-white backdrop-blur-md">
            <ChevronLeft className="h-6 w-6" />
          </button>
          <button type="button" onClick={share} aria-label="Share profile" className="grid h-10 w-10 place-items-center rounded-full bg-black/30 text-white backdrop-blur-md">
            <Share2 className="h-[18px] w-[18px]" />
          </button>
        </div>
      </div>

      <div className="px-4 pb-4">
        <div className="relative z-10 -mt-11 flex items-end justify-between">
          <div className="rounded-full bg-white p-1 shadow-[0_6px_20px_rgba(11,31,58,0.18)]">
            <Avatar name={p.name} src={p.avatarUrl} size={88} />
          </div>
          <div className="mb-1 flex items-center gap-2">
            <SaveButton providerUserId={p.userId} />
            <FollowButton providerUserId={p.userId} onChange={setFollowers} />
          </div>
        </div>

        <div className="mt-2.5">
          <h1 className="flex items-center gap-1.5 text-[24px] font-bold leading-tight tracking-tight text-navy">
            <span className="min-w-0 break-words">{p.name}</span>
            {p.verified ? <BadgeCheck className="h-6 w-6 shrink-0 text-green" aria-label="Verified provider" /> : null}
          </h1>
          {p.headline ? <div className="mt-0.5 text-[15px] font-medium text-[#3A3F47]">{p.headline}</div> : null}
          {p.location ? (
            <div className="mt-1 flex items-center gap-1 text-[14px] text-muted-foreground"><MapPin className="h-3.5 w-3.5" />{p.location}</div>
          ) : null}
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {p.featured ? <span className="rounded-full bg-orange-soft px-2.5 py-1 text-[12px] font-semibold text-[#9A3412]">Featured provider</span> : null}
            {p.verified ? <span className="inline-flex items-center gap-1 rounded-full bg-green-soft px-2.5 py-1 text-[12px] font-semibold text-[#166534]"><ShieldCheck className="h-3.5 w-3.5" />Verified</span> : null}
            {p.identityVerified ? <span className="inline-flex items-center gap-1 rounded-full bg-[#EEF2F8] px-2.5 py-1 text-[12px] font-semibold text-navy"><BadgeCheck className="h-3.5 w-3.5" />Phone verified</span> : null}
            {p.yearsExperience ? <span className="rounded-full bg-[#EEF2F8] px-2.5 py-1 text-[12px] font-semibold text-navy">{p.yearsExperience}+ yrs experience</span> : null}
            {p.availability === "available" ? <span className="inline-flex items-center gap-1 rounded-full bg-green-soft px-2.5 py-1 text-[12px] font-semibold text-[#166534]"><span className="h-1.5 w-1.5 rounded-full bg-green" />Available</span> : null}
          </div>
          {p.bio ? (
            <p className={`mt-3 whitespace-pre-line text-[15px] leading-relaxed text-[#3A3F47] ${bioOpen ? "" : "line-clamp-3"}`}>
              {p.bio}
            </p>
          ) : null}
          {p.bio && p.bio.length > 160 ? (
            <button type="button" onClick={() => setBioOpen((v) => !v)} className="mt-1 text-[14px] font-semibold text-orange-ink">{bioOpen ? "Show less" : "Read more"}</button>
          ) : null}
        </div>

        <div className="mt-4 grid grid-cols-3 divide-x-[0.5px] divide-[rgba(60,60,67,0.16)] rounded-2xl bg-background py-3 text-center">
          {stats.map((s) => (
            <div key={s.label}>
              <div className="flex items-center justify-center gap-1 text-[19px] font-bold text-navy">{s.icon}{s.value}</div>
              <div className="text-[12px] text-muted-foreground">{s.label}</div>
            </div>
          ))}
        </div>

        <div className="mt-4">{actions}</div>
      </div>
    </div>
  );

  const tabs: { key: TabKey; label: string; count: number }[] = [
    { key: "posts", label: "Posts", count: p.posts.length },
    { key: "services", label: "Services", count: p.services.length },
    { key: "reviews", label: "Reviews", count: ratingCount },
  ];

  const tabBar = (
    <div className="tg-glass sticky top-0 z-20 -mx-4 px-4 py-2.5 lg:top-16 lg:mx-0 lg:rounded-2xl lg:px-0">
      <div role="tablist" className="grid grid-cols-3 rounded-xl bg-[rgba(118,118,128,0.12)] p-0.5">
        {tabs.map((t) => (
          <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
            className={`h-9 rounded-[10px] text-[14px] font-semibold transition-all ${tab === t.key ? "bg-white text-navy shadow-[0_2px_6px_rgba(0,0,0,0.08)]" : "text-muted-foreground"}`}>
            {t.label}{t.count ? <span className="ml-1 font-medium opacity-60">{t.count}</span> : null}
          </button>
        ))}
      </div>
    </div>
  );

  const postsTab = (
    <div className="flex flex-col gap-3">
      {gallery.length >= 3 ? (
        <div className="tg-card p-3">
          <div className="mb-2 flex items-center gap-1.5 text-[14px] font-semibold text-navy"><Images className="h-4 w-4" />Work gallery</div>
          <div className="grid grid-cols-3 gap-1.5">
            {gallery.map((src, i) => (
              <img key={i} src={src} alt="" loading="lazy" className="aspect-square w-full rounded-lg object-cover" />
            ))}
          </div>
        </div>
      ) : null}
      {p.posts.length === 0 ? (
        <EmptyCard title="No posts yet" sub={`Updates and finished jobs from ${p.name.split(" ")[0]} will show up here.`} />
      ) : (
        p.posts.map((post) => <PostCard key={post.id} post={post} />)
      )}
    </div>
  );

  const servicesTab = p.services.length === 0 ? (
    <EmptyCard title="No services listed yet" />
  ) : (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
      {p.services.map((s) => {
        const img = s.photos?.[0];
        const price = ugx(s.price_min_ugx ?? s.price_fixed_ugx ?? s.price_guidance_ugx);
        return (
          <Link key={s.id} to="/service/$id" params={{ id: s.id }} className="tg-card overflow-hidden transition-transform active:scale-[0.98]">
            <div className="relative aspect-[4/3] bg-background">
              {img ? <img src={img} alt="" loading="lazy" className="h-full w-full object-cover" /> : (
                <div className="grid h-full w-full place-items-center text-muted-foreground"><ImageIcon className="h-7 w-7" /></div>
              )}
              {s.is_primary ? <span className="absolute left-2 top-2 rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-navy backdrop-blur">Main service</span> : null}
            </div>
            <div className="p-3">
              <div className="line-clamp-2 text-[15px] font-semibold leading-snug">{s.title}</div>
              {s.subcategory ? <div className="mt-0.5 truncate text-[12px] text-muted-foreground">{s.subcategory}</div> : null}
              <div className="mt-1.5 text-[14px] font-bold text-navy">{price ? `${s.price_type === "starting_from" ? "From " : ""}${price}` : "Contact for price"}</div>
            </div>
          </Link>
        );
      })}
    </div>
  );

  const reviewsTab = (
    <div className="flex flex-col gap-3">
      <div className="tg-card flex items-center gap-5 p-4">
        <div className="shrink-0 text-center">
          <div className="text-[42px] font-bold leading-none tracking-tight text-navy">{ratingCount ? avg.toFixed(1) : "—"}</div>
          <div className="mt-1 text-[15px] tracking-[1px] text-orange">{stars(avg)}</div>
          <div className="mt-0.5 text-[12px] text-muted-foreground">{ratingCount} review{ratingCount === 1 ? "" : "s"}</div>
        </div>
        <div className="flex flex-1 flex-col gap-[5px]">
          {bars.map((b) => (
            <div key={b.star} className="flex items-center gap-2 text-[12px] text-muted-foreground">
              <span className="w-2.5">{b.star}</span>
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#EFEFF4]"><span className="block h-full rounded-full bg-orange" style={{ width: `${b.pct}%` }} /></span>
              <span className="w-5 text-right">{b.n}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="flex gap-2">
        {p.canReview ? (
          <button type="button" onClick={p.onWriteReview} className="tg-btn h-11 flex-1 text-[15px]"><PenLine className="h-4 w-4" />Write a review</button>
        ) : null}
        {user && user.id !== p.userId ? (
          <button type="button" onClick={p.onRecommend} className="tg-btn-2 h-11 flex-1 text-[15px]"><ThumbsUp className="h-4 w-4" />Recommend</button>
        ) : null}
      </div>
      {allReviews.length === 0 ? (
        <EmptyCard title="No reviews yet" sub="Reviews from customers who completed a job will show up here." />
      ) : (
        allReviews.map((r) => (
          <div key={r.id} className="tg-card p-4">
            <div className="flex items-center gap-2.5">
              <Avatar name={r.who?.full_name || "Member"} src={r.who?.avatar_url} size={38} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[15px] font-semibold">{r.who?.full_name || "Tuungane member"}</div>
                <div className="truncate text-[12px] text-muted-foreground">{[r.service, shortDate(r.created_at)].filter(Boolean).join(" · ")}</div>
              </div>
              <span className="shrink-0 text-[13px] tracking-[1px] text-orange">{stars(r.rating)}</span>
            </div>
            {r.verifiedJob ? (
              <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-green-soft px-2 py-0.5 text-[11px] font-semibold text-[#166534]"><ShieldCheck className="h-3 w-3" />Verified Tuungane job</span>
            ) : null}
            {r.text ? <p className="mt-2 text-[15px] leading-relaxed text-[#1C1C1E]">{r.text}</p> : null}
            {r.media.length ? (
              <div className="mt-2.5 flex gap-2 overflow-x-auto">
                {r.media.map((u, i) => <img key={i} src={u} alt="Review photo" className="h-20 w-20 shrink-0 rounded-lg object-cover" />)}
              </div>
            ) : null}
          </div>
        ))
      )}
      {p.recs.length ? (
        <>
          <div className="flex items-baseline justify-between pt-2">
            <h3 className="tg-h2 text-[19px]">Endorsements</h3>
            <span className="text-[13px] text-muted-foreground">From people they’ve worked with</span>
          </div>
          <div className="tg-card divide-y-[0.5px] divide-[rgba(60,60,67,0.14)] overflow-hidden">
            {p.recs.map((r) => (
              <div key={r.id} className="tg-row items-start">
                <Avatar name={r.profile?.full_name || "Member"} src={r.profile?.avatar_url} size={34} />
                <div className="min-w-0 flex-1">
                  <div className="text-[14px] font-semibold">{r.profile?.full_name || "Member"}{r.service ? <span className="font-normal text-muted-foreground"> · {r.service}</span> : null}</div>
                  {r.message ? <div className="text-[14px] text-[#3A3F47]">“{r.message}”</div> : null}
                </div>
              </div>
            ))}
          </div>
        </>
      ) : null}
    </div>
  );

  return (
    <div className="min-h-screen bg-background pb-28">
      {p.previewing ? (
        <div className="tg-glass sticky top-0 z-30 flex items-center justify-between border-b-[0.5px] border-[rgba(60,60,67,0.2)] px-4 py-2.5">
          <span className="text-[14px] font-semibold text-navy">Previewing your public profile</span>
          <button type="button" onClick={p.onExitPreview} className="text-[15px] font-semibold text-orange-ink">Done</button>
        </div>
      ) : null}
      <div className="mx-auto max-w-6xl lg:px-6 lg:pt-6">
        <div className="lg:mb-3 hidden items-center justify-between lg:flex">
          <button type="button" onClick={() => window.history.back()} className="flex items-center text-[17px] text-orange-ink"><ChevronLeft className="h-6 w-6" />Back</button>
          <button type="button" onClick={share} className="tg-chip flex items-center gap-1.5"><Share2 className="h-4 w-4" />Share</button>
        </div>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:gap-6">
          <aside className="lg:sticky lg:top-20 lg:w-[360px] lg:shrink-0">{identity}</aside>
          <main className="min-w-0 flex-1 px-4 lg:px-0">
            {tabBar}
            <div key={tab} className="tg-fade-in pt-3">
              {tab === "posts" ? postsTab : tab === "services" ? servicesTab : reviewsTab}
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}
