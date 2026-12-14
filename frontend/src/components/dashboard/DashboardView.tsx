import { useEffect, useMemo, useState, forwardRef, Ref, useRef } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { Search, MoreHorizontal, Star, Wrench, Zap, Sparkles, Heart, MessageCircle, MessageSquare, Send, MapPin, ChevronRight, ChevronLeft, CalendarPlus, LayoutGrid, Sliders } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { apiClient } from "@/lib/api";
import { FeedAvatar } from "@/components/feed/FeedAvatar";
import { Avatar } from "@/components/social/Avatar";
import { useUserLocation } from "@/hooks/use-user-location";
import { toast } from "sonner";
import { PostMedia } from "@/components/social/PostMedia";

import { useInfiniteQuery } from "@tanstack/react-query";
import { MobileSearchBar } from "@/components/MobileSearchBar";
import { CategoryScroll } from "@/components/CategoryScroll";
import { getOptimizedImageUrl } from "@/lib/image";
import { useMyCounts } from "@/components/Header";
import { ClipboardList, TrendingUp, Plus, BadgeCheck, Share2 } from "lucide-react";
import { NotificationsBell } from "@/components/NotificationsBell";

/* ---------- helpers ---------- */

function shuffleArray<T>(arr: T[], seed: number): T[] {
  const out = [...arr];
  let s = seed;
  for (let i = out.length - 1; i > 0; i--) {
    s = (s * 16807 + 0) % 2147483647;
    const j = s % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function timeSeed(): number {
  return Math.floor(Date.now() / (1000 * 60 * 10));
}

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(dateStr).toLocaleDateString();
}

const POST_TYPE_LABELS: Record<string, string> = {
  work_update: "Work Update",
  available: "Available Now",
  new_service: "New Service",
  completed_job: "Completed Job",
  before_after: "Before & After",
  opportunity_shared: "Opportunity",
};

const VIEWED_POSTS_STORAGE_KEY = "tuungane_viewed_posts_v1";

function getViewedPosts(): Set<string> {
  try {
    const raw = localStorage.getItem(VIEWED_POSTS_STORAGE_KEY);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) return new Set(arr);
    }
  } catch {}
  return new Set();
}

function markPostViewed(id: string) {
  try {
    const set = getViewedPosts();
    set.add(id);
    const arr = Array.from(set).slice(-300);
    localStorage.setItem(VIEWED_POSTS_STORAGE_KEY, JSON.stringify(arr));
  } catch {}
}

/* ---------- types ---------- */

type FeedItem =
  | { type: "provider"; id: string; data: any }
  | { type: "request"; id: string; data: any }
  | { type: "timeline_post"; id: string; data: any }
  | { type: "carousel_services"; id: string; data: any[] }
  | { type: "carousel_requests"; id: string; data: any[] }
  | { type: "carousel_opportunities"; id: string; data: any[] };

export function DashboardView() {
  const { user } = useAuth();
  const { location: userLoc } = useUserLocation();
  const [feedViewMode, setFeedViewMode] = useState<"slides" | "grid">("slides");
  const [feedFilter, setFeedFilter] = useState<"all" | "recent" | "work">("all");
  const [viewedPostIds, setViewedPostIds] = useState<Set<string>>(() => getViewedPosts());
  const [feedRandomSeed] = useState(() => Math.floor(Math.random() * 1000000) + 1);

  const { data, isLoading, fetchNextPage, hasNextPage, isFetchingNextPage } = useInfiniteQuery({
    queryKey: ["dashboard-data", userLoc?.latitude, userLoc?.longitude],
    initialPageParam: 1,
    queryFn: async ({ pageParam = 1 }) => {
      const hasCoords = userLoc?.latitude != null && userLoc?.longitude != null;
      const params: any = { page: pageParam, limit: 15 };
      if (hasCoords) {
        params.latitude = userLoc!.latitude;
        params.longitude = userLoc!.longitude;
      }

      const homeRes = await apiClient.get("/feed/home", { params }).catch(() => ({ data: { data: {} } }));
      const homeData = homeRes.data?.data || homeRes.data || {};

      const requestsData = homeData.requests || [];
      const formattedRequests = requestsData.map((r: any) => ({
        id: r.id,
        author: r.posted_as_name || r.customer_name || "A member",
        avatar: r.posted_as_avatar_url || r.customer_avatar_url || null,
        time: new Date(r.created_at).toLocaleDateString(),
        timeRaw: r.created_at,
        location: r.area || r.town || r.district || "Uganda",
        title: r.title || r.service_needed,
        budget: r.budget_range || (r.price ? `UGX ${r.price}` : "Negotiable"),
        content: (r.title || r.service_needed) + (r.description ? ` - ${r.description}` : ""),
      }));

      const formattedProfiles = (homeData.providers || []).map((p: any) => ({
        id: p.service_id || p.user_id,
        owner_id: p.user_id,
        slug: p.slug,
        name: p.business_name || p.name || p.profile?.full_name || "Provider",
        cover_url: (p.media_urls && p.media_urls.length > 0 ? p.media_urls[0] : null) || p.cover_url || null,
        media_urls: p.media_urls || [],
        photos: p.photos || p.media_urls || [],
        avatar_url: p.avatar_url || p.profile?.avatar_url || null,
        category_slug: p.category_slug || "",
        subcategory: p.subcategory || p.category_slug || "Service Provider",
        bio: p.bio || "",
        town: p.town || "",
        district: p.district || "",
        area: p.area || "",
        verified: p.verified || "",
        availability: p.availability || "",
      }));

      const formattedTimeline = (homeData.timelinePosts || []).map((tp: any) => ({
        id: tp.id,
        authorName: tp.author?.full_name || "Service Provider",
        authorAvatar: tp.author?.avatar_url || null,
        text: tp.text || "",
        mediaUrls: tp.media_urls || [],
        postType: tp.post_type || "work_update",
        categorySlug: tp.category_slug || null,
        location: tp.area || tp.town || tp.district || tp.location || "",
        createdAt: tp.created_at,
        isVerified: tp.is_verified || false,
        providerId: tp.provider_user_id,
        serviceId: tp.service_id,
      }));

      return {
        profiles: formattedProfiles,
        requests: formattedRequests,
        timelinePosts: formattedTimeline,
        nextPage: (formattedProfiles.length + formattedRequests.length + formattedTimeline.length) > 0 ? pageParam + 1 : undefined,
      };
    },
    getNextPageParam: (lastPage) => lastPage.nextPage,
    staleTime: 1000 * 60 * 5,
  });

  const { carouselServices, carouselRequests, carouselOpportunities } = useMemo(() => {
    if (!data || !data.pages[0]) return { carouselServices: [], carouselRequests: [], carouselOpportunities: [] };
    const firstPage = data.pages[0];
    
    const services = shuffleArray([...firstPage.profiles], timeSeed()).slice(0, 10);
    const requests = firstPage.requests.slice(0, 10);
    const opps = firstPage.timelinePosts.filter((tp: any) => {
      if (tp.postType === "opportunity_shared") return true;
      if (tp.text && typeof tp.text === 'string' && tp.text.trim().startsWith('{')) {
        try {
          const p = JSON.parse(tp.text);
          return p.type === 'job_opportunity' || p.type === 'job_request';
        } catch { return false; }
      }
      return false;
    }).slice(0, 10);
    
    return { carouselServices: services, carouselRequests: requests, carouselOpportunities: opps };
  }, [data]);

  const { mixedFeed, latestPostIdToMark } = useMemo(() => {
    if (!data) return { mixedFeed: [], latestPostIdToMark: null };

    // 1. Gather all timeline posts across pages, strictly deduplicated by id (never repeating)
    const postsById = new Map<string, any>();
    data.pages.forEach((page) => {
      (page.timelinePosts || []).forEach((tp: any) => {
        if (tp && tp.id && !postsById.has(tp.id)) {
          postsById.set(tp.id, tp);
        }
      });
    });
    const uniqueTimelinePosts = Array.from(postsById.values());

    // 2. Sort all posts chronologically by created_at descending
    const byDate = [...uniqueTimelinePosts].sort((a, b) => {
      const tA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const tB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return tB - tA;
    });

    // 3. Determine if the latest post has NOT been viewed yet
    const latestPost = byDate[0] || null;
    const isLatestUnviewed = Boolean(latestPost && !viewedPostIds.has(latestPost.id));

    let orderedPosts: any[] = [];
    let toMark: string | null = null;

    if (isLatestUnviewed && latestPost) {
      // The unviewed latest post stays strictly at the top
      toMark = latestPost.id;
      // The remaining posts are shuffled in a random pattern
      const remainingShuffled = shuffleArray(byDate.slice(1), feedRandomSeed);
      orderedPosts = [latestPost, ...remainingShuffled];
    } else {
      // If the user has already viewed the latest post, all posts are in a random pattern
      orderedPosts = shuffleArray(byDate, feedRandomSeed);
    }

    const finalFeed: FeedItem[] = [];
    let requestsInjected = false;
    let oppsInjected = false;

    orderedPosts.forEach((tp, index) => {
      finalFeed.push({ type: "timeline_post", id: `tp-${tp.id}`, data: tp });
      if (index === 4 && carouselRequests.length > 0 && !requestsInjected) {
        finalFeed.push({ type: "carousel_requests", id: "cr_1", data: carouselRequests });
        requestsInjected = true;
      }
      if (index === 9 && carouselOpportunities.length > 0 && !oppsInjected) {
        finalFeed.push({ type: "carousel_opportunities", id: "co_1", data: carouselOpportunities });
        oppsInjected = true;
      }
    });

    if (!requestsInjected && carouselRequests.length > 0 && orderedPosts.length > 0) {
      finalFeed.push({ type: "carousel_requests", id: "cr_1", data: carouselRequests });
    }
    if (!oppsInjected && carouselOpportunities.length > 0 && orderedPosts.length > 0) {
      finalFeed.push({ type: "carousel_opportunities", id: "co_1", data: carouselOpportunities });
    }

    return { mixedFeed: finalFeed, latestPostIdToMark: toMark };
  }, [data, carouselServices, carouselRequests, carouselOpportunities, viewedPostIds, feedRandomSeed]);

  // Mark latest post as viewed once user has had it on screen
  useEffect(() => {
    if (latestPostIdToMark) {
      const timer = setTimeout(() => {
        markPostViewed(latestPostIdToMark);
        setViewedPostIds((prev) => new Set([...prev, latestPostIdToMark]));
      }, 3500);
      return () => clearTimeout(timer);
    }
  }, [latestPostIdToMark]);

  const posts = useMemo(() => {
    const list = mixedFeed.filter((i) => i.type === "timeline_post").map((i) => i.data as any);
    if (feedFilter === "recent") {
      return list.slice().sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
    }
    if (feedFilter === "work") return list.filter((p) => p.postType === "work_update");
    return list;
  }, [mixedFeed, feedFilter]);

  const filterPills = (
    <div role="tablist" aria-label="Filter updates" className="flex gap-2">
      {([
        ["all", "All"],
        ["recent", "Recent"],
        ["work", "Work updates"],
      ] as const).map(([k, label]) => (
        <button key={k} role="tab" aria-selected={feedFilter === k} type="button" className="tg-chip" data-active={feedFilter === k} onClick={() => setFeedFilter(k)}>
          {label}
        </button>
      ))}
    </div>
  );

  const createBtn = (
    <Link to={(user ? "/posts/new" : "/login") as never} className="tg-btn h-12 w-full text-[16px]">
      <Plus className="h-5 w-5" strokeWidth={2.5} />
      Create a post
    </Link>
  );

  const feedList = (
    <>
      {isLoading ? (
        <div className="space-y-3">
          <div className="h-40 animate-pulse rounded-2xl bg-black/[0.06]" />
          <div className="h-64 animate-pulse rounded-2xl bg-black/[0.06]" />
        </div>
      ) : posts.length === 0 ? (
        <div className="tg-card px-4 py-8 text-center">
          <div className="text-[16px] font-semibold text-navy">{feedFilter === "work" ? "No work updates yet" : "No posts yet"}</div>
          <div className="mt-1 text-[13px] text-muted-foreground">Be the first to share an update with the community.</div>
        </div>
      ) : (
        <div className="flex flex-col gap-3 pb-6">
          {posts.map((p) => (
            <TimelinePostCard key={p.id} data={p} />
          ))}
        </div>
      )}
      {hasNextPage && (
        <div
          className="w-full py-6 text-center"
          ref={(el) => {
            if (!el) return;
            const observer = new IntersectionObserver(
              ([entry]) => {
                if (entry.isIntersecting && hasNextPage && !isFetchingNextPage) fetchNextPage();
              },
              { rootMargin: "200px" },
            );
            observer.observe(el);
            return () => observer.disconnect();
          }}
        >
          {isFetchingNextPage ? <span className="text-[14px] text-muted-foreground">Loading more…</span> : null}
        </div>
      )}
    </>
  );

  return (
    <div className="min-h-screen bg-background">
      {/* MOBILE */}
      <div className="md:hidden">
        <div className="flex flex-col gap-3 px-4 pt-5">
          <div className="flex items-center justify-between">
            <h1 className="tg-title">Feed</h1>
            {user ? <NotificationsBell /> : null}
          </div>
          {filterPills}
          {createBtn}
        </div>
        <div className="px-4 pt-3">{feedList}</div>
      </div>

      {/* DESKTOP */}
      <main className="mx-auto hidden w-full max-w-[1320px] flex-wrap items-start gap-6 px-6 pb-16 pt-7 md:flex">
        <aside className="max-w-[250px] flex-[1_1_220px] lg:sticky lg:top-24">
          <LeftSidebar user={user} />
        </aside>
        <section className="flex min-w-0 max-w-[640px] flex-[999_1_520px] flex-col gap-4">
          <h1 className="text-[34px] font-bold tracking-[-0.025em] text-navy">Community feed</h1>
          <div className="flex flex-wrap items-center justify-between gap-3">
            {filterPills}
            <div className="w-[220px]">{createBtn}</div>
          </div>
          {feedList}
        </section>
        <aside className="max-w-[340px] flex-[1_1_300px] lg:sticky lg:top-24">
          <RightSidebar />
        </aside>
      </main>
    </div>
  );
}

/* ---------- Sidebar Components (Desktop Only) ---------- */

function LeftSidebar({ user }: { user: any }) {
  const counts = useMyCounts();
  const links = [
    { to: "/feed", label: "Community feed", icon: <MessageSquare className="h-5 w-5" />, active: true },
    { to: "/services", label: "Services directory", icon: <Search className="h-5 w-5 text-muted-foreground" /> },
    { to: "/categories", label: "Categories", icon: <LayoutGrid className="h-5 w-5 text-muted-foreground" /> },
    ...(user
      ? [
          { to: "/me/jobs", label: "My jobs", icon: <ClipboardList className="h-5 w-5 text-muted-foreground" />, count: counts.activeRequests || 0 },
          { to: "/me/services", label: "My services", icon: <Sparkles className="h-5 w-5 text-muted-foreground" /> },
          { to: "/messages", label: "Messages", icon: <MessageCircle className="h-5 w-5 text-muted-foreground" />, badge: counts.unreadMessages || 0 },
          { to: "/affiliate", label: "Promote & Earn", icon: <TrendingUp className="h-5 w-5 text-muted-foreground" /> },
        ]
      : []),
  ];
  return (
    <div>
      <div className="px-3 pb-2.5 text-[13px] font-bold uppercase tracking-[0.04em] text-muted-foreground">Shortcuts</div>
      <nav className="flex flex-col gap-0.5">
        {links.map((l: any) => (
          <Link
            key={l.to}
            to={l.to as never}
            className={`flex min-h-6 items-center gap-3 rounded-[10px] px-3 py-2.5 text-[15px] font-medium ${l.active ? "bg-[rgba(194,65,12,0.1)] font-semibold text-[#9A3412]" : "text-[#1C1C1E] hover:bg-[rgba(11,31,58,0.06)]"}`}
          >
            {l.icon}
            <span className="flex-1">{l.label}</span>
            {l.badge ? (
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-orange px-1.5 text-[12px] font-bold text-white">{l.badge}</span>
            ) : l.count ? (
              <span className="text-[13px] text-muted-foreground">{l.count}</span>
            ) : null}
          </Link>
        ))}
      </nav>
    </div>
  );
}

function RightSidebar() {
  const popular = [
    { slug: "home-repair", name: "Home Repair & Maintenance" },
    { slug: "cleaning", name: "Cleaning & Home Care" },
    { slug: "beauty", name: "Beauty, Fashion & Personal Care" },
    { slug: "transport", name: "Transport, Delivery & Logistics" },
    { slug: "events", name: "Events, Media & Entertainment" },
  ];
  return (
    <div className="tg-card p-4">
      <div className="flex items-baseline justify-between">
        <h2 className="text-[18px] font-bold tracking-[-0.01em] text-navy">Popular categories</h2>
        <Link to="/categories" className="text-[14px] text-orange-ink">See all</Link>
      </div>
      <div className="mt-2 flex flex-col">
        {popular.map((c) => (
          <Link key={c.slug} to="/categories/$slug" params={{ slug: c.slug }} className="flex items-center justify-between border-b-[0.5px] border-[rgba(60,60,67,0.12)] py-2.5 text-[15px] font-medium text-[#1C1C1E] last:border-0">
            {c.name}
            <ChevronRight className="h-4 w-4 text-[#A1A1AA]" />
          </Link>
        ))}
      </div>
    </div>
  );
}

function ProviderCard({ data }: { data: any }) {
  const [imgError, setImgError] = useState(false);
  
  const id = data.id || data.owner_id;
  const profileSlug = data.slug || data.profile?.slug || id;
  const name = data.business_name || data.name || data.profile?.full_name || "Provider";
  const isVerified = data.verified === "verified" || data.verified === "featured";
  const location = data.town || data.district || data.area || "Uganda";
  const category = data.subcategory || data.category_slug || data.profile_type || "Service Provider";
  // Prioritize the service's photo and do not show the service provider's profile avatar
  const coverUrl = (data.media_urls && data.media_urls.length > 0 ? data.media_urls[0] : null) || data.photos?.[0] || data.cover_url || null;
  
  return (
    <div className="group flex flex-col overflow-hidden rounded-[20px] bg-white shadow-[0_4px_20px_rgb(0,0,0,0.06)] border border-border/40 relative h-full">
      <Link to="/service/$id" params={{ id: id }} className="relative aspect-[4/3] w-full shrink-0 overflow-hidden bg-muted block">
        {coverUrl && !imgError ? (
          <img 
            src={coverUrl} 
            alt={name} 
            className="absolute inset-0 h-full w-full object-cover" 
            onError={() => setImgError(true)} 
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-surface absolute inset-0">
            <span className="font-display text-3xl font-bold uppercase text-muted-foreground/30">{name.substring(0, 2)}</span>
          </div>
        )}
        {isVerified && (
          <div className="absolute top-2 right-2 flex items-center justify-center rounded-full bg-white/95 p-1.5 shadow-sm backdrop-blur-sm">
            <span className="flex h-3.5 w-3.5 items-center justify-center text-green-600">✓</span>
          </div>
        )}
      </Link>
      <div className="p-2 flex flex-col flex-1">
         <div className="flex items-start justify-between gap-1">
            <Link to="/service/$id" params={{ id: id }} className="font-display text-[16px] font-bold leading-tight text-[#1A1A1A] line-clamp-1 block tracking-tight hover:text-orange transition-colors">
               {name}
            </Link>
         </div>
         <p className="text-[12px] font-medium text-[#8F8F8F] line-clamp-1">{category}</p>
         <div className="mt-1 flex items-center gap-2 text-[11px] font-bold text-[#4A4A4A] truncate">
           <div className="flex items-center gap-1">
             <MapPin className="h-3 w-3 text-[#8F8F8F] shrink-0" />
             <span className="truncate">{location}</span>
           </div>
         </div>
         <div className="mt-auto pt-2.5 flex items-center gap-1.5">
            <Link 
              to="/service/$id" params={{ id: id }}
              className="flex h-[36px] flex-1 items-center justify-center rounded-[8px] bg-orange text-[12.5px] font-bold text-white hover:brightness-110 transition-all shadow-[0_4px_12px_rgba(249,115,22,0.3)]"
            >
               View details
            </Link>
            <div 
              role="button"
              onClick={(e) => { e.preventDefault(); }}
              className="flex h-[36px] w-[36px] shrink-0 items-center justify-center rounded-[8px] border border-orange/20 bg-orange/5 text-orange hover:bg-orange/10 transition-colors cursor-pointer"
            >
               <MessageCircle className="h-4 w-4 pointer-events-none" />
            </div>
         </div>
      </div>
    </div>
  );
}

/* ---------- request card ---------- */

function RequestCard({ data }: { data: any }) {
  return (
    <div className="flex flex-col rounded-2xl border border-navy/20 bg-navy/[0.03] shadow-sm overflow-hidden">
      <div className="p-4 flex-1">
        <div className="flex items-center gap-2 mb-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-navy/10 text-navy">
            <Search className="h-4 w-4" />
          </div>
          <div className="flex-1 min-w-0">
            <span className="text-xs font-bold text-navy">Service Request</span>
            <p className="text-[10px] text-muted-foreground truncate">{data.author} • {data.location}</p>
          </div>
          <span className="text-[10px] text-muted-foreground shrink-0">{data.time}</span>
        </div>
        <h3 className="text-sm font-bold text-navy mb-1">{data.title}</h3>
        <p className="text-xs text-muted-foreground font-medium">Budget: {data.budget}</p>
      </div>

      {/* CTA */}
      <div className="px-4 pb-4">
        <button className="w-full rounded-full bg-orange py-2.5 text-xs font-bold text-white hover:brightness-110 transition-all">
          Send Quote
        </button>
      </div>
    </div>
  );
}

/* ---------- timeline post card ---------- */

function TimelinePostCard({ data, viewMode = "slides" }: { data: any; viewMode?: "slides" | "grid" }) {
  const { user } = useAuth();
  const nav = useNavigate();
  const label = POST_TYPE_LABELS[data.postType] || "Update";
  const hasImages = data.mediaUrls && data.mediaUrls.length > 0;

  let parsedJob: any = null;
  let customLabel = label;
  let isJobPost = false;
  if (data.text && typeof data.text === 'string' && data.text.trim().startsWith('{') && data.text.trim().endsWith('}')) {
    try {
      const p = JSON.parse(data.text);
      if (p.type === 'job_opportunity' || p.type === 'job_request') {
        parsedJob = p;
        isJobPost = true;
        customLabel = p.type === 'job_opportunity' ? 'Hiring' : 'Need a job';
      }
    } catch { /* ignore */ }
  }

  const [likes, setLikes] = useState(0);
  const [liked, setLiked] = useState(false);
  const [commentCount, setCommentCount] = useState(0);
  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState<Array<{ id: string; user_id: string; text: string; created_at: string; profile?: { full_name: string; avatar_url: string | null } }>>([]);
  const [newComment, setNewComment] = useState("");
  const [commentBusy, setCommentBusy] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const res = await apiClient(`/social/posts/${data.id}/interactions`);
        if (res.data) {
          setLikes(res.data.likes);
          setLiked(res.data.liked);
          setCommentCount(res.data.commentCount);
        }
      } catch { /* ignore */ }
    })();
  }, [data.id, user]);

  const requireAuth = () => {
    if (!user) { nav({ to: "/login", search: { tab: "login", redirect: window.location.pathname } as never }); return false; }
    return true;
  };

  const toggleLike = async () => {
    if (!requireAuth() || !user) return;
    try {
      const res = await apiClient.post(`/social/posts/${data.id}/likes`, {});
      if (res.liked !== liked) {
        setLiked(res.liked);
        setLikes(l => res.liked ? l + 1 : Math.max(0, l - 1));
      }
    } catch {
      toast.error("Failed to like post");
    }
  };

  const loadComments = async () => {
    try {
      const res = await apiClient(`/social/posts/${data.id}/comments`);
      setComments(res.data || []);
      setCommentCount((res.data || []).length);
    } catch { /* ignore */ }
  };

  const addComment = async () => {
    if (!requireAuth() || !user || !newComment.trim()) return;
    setCommentBusy(true);
    try {
      await apiClient.post(`/social/posts/${data.id}/comments`, { text: newComment.trim() });
      setNewComment("");
      loadComments();
    } catch (err: any) {
      toast.error(err.message || "Failed to add comment");
    } finally {
      setCommentBusy(false);
    }
  };

  const toggleComments = () => {
    setShowComments(v => !v);
    if (!showComments) loadComments();
  };

  return (
    <article className="tg-card overflow-hidden">
      <div className="flex items-center gap-2.5 px-3.5 pb-2.5 pt-3.5">
        <FeedAvatar src={data.authorAvatar} name={data.authorName} size={40} />
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-1 text-[15px] font-semibold">
            <span className="truncate">{data.authorName}</span>
            {data.isVerified ? <BadgeCheck className="h-[15px] w-[15px] shrink-0 text-green" aria-label="Verified" /> : null}
          </div>
          <div className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[12px] text-muted-foreground">
            <span className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${isJobPost ? "bg-green-soft text-[#166534]" : "bg-[#E8F1FD] text-[#1D4ED8]"}`}>{customLabel}</span>
            <span className="truncate">
              {timeAgo(data.createdAt)}
              {data.location ? ` · ${data.location}` : ""}
            </span>
          </div>
        </div>
      </div>

      {(() => {
        if (!data.text) return null;
        if (isJobPost && parsedJob) {
          return (
            <div className="mx-3.5 mb-2.5 rounded-xl bg-background p-3.5">
              <div className="mb-1.5 text-[16px] font-semibold text-navy">{parsedJob.job_title}</div>
              <div className="flex flex-col gap-1 text-[14px] text-[#3A3F47]">
                {parsedJob.company_name && <p><span className="font-medium text-navy">Company:</span> {parsedJob.company_name}</p>}
                {parsedJob.location && <p><span className="font-medium text-navy">Location:</span> {parsedJob.location}</p>}
                {parsedJob.salary && <p><span className="font-medium text-navy">Salary:</span> {parsedJob.salary}</p>}
                {parsedJob.qualification && <p><span className="font-medium text-navy">Qualification:</span> {parsedJob.qualification}</p>}
              </div>
            </div>
          );
        }
        return (
          <p className="mx-3.5 mb-2.5 whitespace-pre-line text-[15px] leading-relaxed text-[#1C1C1E]">
            {data.text.length > 280 ? data.text.slice(0, 280) + "…" : data.text}
          </p>
        );
      })()}

      {hasImages && (
        <div className="[&_img]:rounded-none">
          <PostMedia urls={data.mediaUrls} alt={data.authorName} viewMode={viewMode} />
        </div>
      )}

      {isJobPost ? (
        <div className="p-3">
          <Link to="/opportunities/$jobId" params={{ jobId: data.id }} className="tg-btn h-11 w-full text-[15px]">
            {parsedJob.type === "job_opportunity" ? "Apply for this job" : "Hire this professional"}
          </Link>
        </div>
      ) : (
        <div className="flex items-center justify-between px-1.5 py-1.5">
          <div className="flex">
            <button type="button" onClick={toggleLike} aria-pressed={liked} className={`flex h-11 items-center gap-1.5 px-2.5 text-[14px] ${liked ? "text-orange-ink" : "text-[#3A3F47]"}`}>
              <Heart className={`h-5 w-5 ${liked ? "fill-current" : ""}`} />
              {likes > 0 ? likes : "Like"}
            </button>
            <button type="button" onClick={toggleComments} aria-expanded={showComments} className="flex h-11 items-center gap-1.5 px-2.5 text-[14px] text-[#3A3F47]">
              <MessageCircle className="h-5 w-5" />
              {commentCount > 0 ? commentCount : "Comment"}
            </button>
            <button
              type="button"
              aria-label="Share"
              onClick={() => {
                const url = `${window.location.origin}/posts/${data.id}`;
                if ((navigator as any).share) (navigator as any).share({ url }).catch(() => {});
                else {
                  navigator.clipboard.writeText(url);
                  toast.success("Link copied");
                }
              }}
              className="flex h-11 items-center px-2.5 text-[#3A3F47]"
            >
              <Share2 className="h-5 w-5" />
            </button>
          </div>
          <Link to="/posts/$id" params={{ id: data.id }} className="flex h-11 items-center gap-0.5 px-2.5 text-[14px] font-medium text-orange-ink">
            View <ChevronRight className="h-4 w-4" />
          </Link>
        </div>
      )}

      {showComments && (
        <div className="space-y-3 border-t-[0.5px] border-[rgba(60,60,67,0.14)] p-3.5">
          {comments.length === 0 && <p className="text-[13px] text-muted-foreground">No comments yet. Be the first to comment.</p>}
          {comments.map((c) => (
            <div key={c.id} className="flex items-start gap-2">
              <Avatar name={c.profile?.full_name ?? "U"} url={c.profile?.avatar_url ?? null} size={28} />
              <div className="flex-1 rounded-xl bg-background px-3 py-2">
                <p className="text-[12px] font-semibold text-navy">
                  {c.profile?.full_name ?? "User"}
                  <span className="ml-1 font-normal text-muted-foreground">· {timeAgo(c.created_at)}</span>
                </p>
                <p className="mt-0.5 text-[14px] text-[#1C1C1E]">{c.text}</p>
              </div>
            </div>
          ))}
          {user ? (
            <div className="flex gap-2">
              <input
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && !commentBusy && addComment()}
                placeholder="Write a comment…"
                aria-label="Write a comment"
                className="h-10 flex-1 rounded-full bg-[rgba(118,118,128,0.1)] px-4 text-[15px] outline-none"
              />
              <button type="button" onClick={addComment} disabled={commentBusy || !newComment.trim()} aria-label="Send comment" className="flex h-10 w-10 items-center justify-center rounded-full bg-orange-ink text-white disabled:opacity-45">
                <Send className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <button type="button" onClick={() => nav({ to: "/login", search: { tab: "login", redirect: window.location.pathname } as never })} className="tg-btn-2 h-10 w-full text-[14px]">
              Sign in to comment
            </button>
          )}
        </div>
      )}
    </article>
  );
}

/* ---------- Dashboard Carousel ---------- */

function DashboardCarousel({ title, items, renderItem, viewAllLink }: any) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [isPaused, setIsPaused] = useState(false);
  
  useEffect(() => {
    if (!items || items.length === 0 || isPaused) return;
    
    const interval = setInterval(() => {
      if (scrollRef.current) {
        const { scrollLeft, scrollWidth, clientWidth } = scrollRef.current;
        if (scrollLeft + clientWidth >= scrollWidth - 20) {
          scrollRef.current.scrollTo({ left: 0, behavior: 'smooth' });
        } else {
          scrollRef.current.scrollBy({ left: 320, behavior: 'smooth' });
        }
      }
    }, 4000);
    
    return () => clearInterval(interval);
  }, [items, isPaused]);

  if (!items || items.length === 0) return null;

  const scroll = (direction: 'left' | 'right') => {
    if (scrollRef.current) {
      const scrollAmount = 320;
      scrollRef.current.scrollBy({ left: direction === 'left' ? -scrollAmount : scrollAmount, behavior: 'smooth' });
    }
  };

  return (
    <div 
      className="mb-8 relative group"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onTouchStart={() => setIsPaused(true)}
      onTouchEnd={() => setIsPaused(false)}
    >
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-lg font-bold text-navy">{title}</h2>
        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-center gap-1">
            <button onClick={() => scroll('left')} className="p-1 rounded-full hover:bg-surface-alt text-navy/50 hover:text-navy transition-colors">
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button onClick={() => scroll('right')} className="p-1 rounded-full hover:bg-surface-alt text-navy/50 hover:text-navy transition-colors">
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
          {viewAllLink && (
            <Link to={viewAllLink} className="text-sm font-semibold text-orange hover:underline">
              View All →
            </Link>
          )}
        </div>
      </div>
      <div ref={scrollRef} className="flex gap-4 overflow-x-auto pb-4 snap-x snap-mandatory hide-scrollbar" style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}>
        {items.map((item: any, idx: number) => (
          <div key={item.id || idx} className="snap-start shrink-0 w-[280px] md:w-[320px]">
            {renderItem(item)}
          </div>
        ))}
        {viewAllLink && items.length >= 3 && (
          <div className="snap-start shrink-0 w-[150px] flex items-center justify-center">
             <Link to={viewAllLink} className="flex flex-col items-center gap-2 text-navy/60 hover:text-orange transition-colors">
               <div className="h-12 w-12 rounded-full bg-surface-alt flex items-center justify-center">
                 <ChevronRight className="h-6 w-6" />
               </div>
               <span className="text-sm font-semibold">See More</span>
             </Link>
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------- carousel section ---------- */

function CarouselSection({ title, items, renderItem, moreLink }: { title: string, items: any[], renderItem: (item: any) => React.ReactNode, moreLink: string }) {
  const scrollRef = useRef<HTMLDivElement>(null);

  if (!items || items.length === 0) return null;

  const scroll = (direction: 'left' | 'right') => {
    if (scrollRef.current) {
      const scrollAmount = 300;
      scrollRef.current.scrollBy({ left: direction === 'left' ? -scrollAmount : scrollAmount, behavior: 'smooth' });
    }
  };

  return (
    <div className="mb-6 -mx-4 px-4 sm:mx-0 sm:px-0 relative group">
      <div className="flex items-center justify-between mb-3 px-1">
        <h2 className="font-display text-lg font-bold text-navy">{title}</h2>
        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-center gap-1">
            <button onClick={() => scroll('left')} className="p-1 rounded-full hover:bg-surface-alt text-navy/50 hover:text-navy transition-colors">
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button onClick={() => scroll('right')} className="p-1 rounded-full hover:bg-surface-alt text-navy/50 hover:text-navy transition-colors">
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
          <Link to={moreLink} className="text-xs font-semibold text-navy hover:text-orange transition-colors">
            View all <span className="text-sm">→</span>
          </Link>
        </div>
      </div>
      <div ref={scrollRef} className="flex gap-4 overflow-x-auto pb-4 snap-x snap-mandatory [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
        {items.map((item, i) => (
          <div key={i} className="w-[280px] shrink-0 snap-start flex flex-col items-stretch">
            {renderItem(item)}
          </div>
        ))}
        <div className="w-[200px] shrink-0 snap-start flex items-center justify-center py-2">
          <Link to={moreLink} className="flex flex-col items-center justify-center gap-2 text-navy hover:text-orange transition-colors h-full min-h-[160px] w-full rounded-2xl border-2 border-dashed border-border hover:border-orange bg-muted/20">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-navy/5">
              <MoreHorizontal className="h-5 w-5" />
            </span>
            <span className="text-sm font-semibold">View More</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
