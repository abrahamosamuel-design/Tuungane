/**
 * Service listing data + display cards for the redesigned marketplace.
 * One hook (`useListings`) feeds Home, All services and Category pages.
 */
import { Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { BadgeCheck, ChevronRight, Heart, MapPin, Zap } from "lucide-react";
import { apiClient } from "@/lib/api";
import { useBoostedSet } from "@/hooks/use-boosted-set";
import { categories } from "@/data/categories";
import { cn } from "@/lib/utils";

export type BrowseProfile = {
  id: string;
  owner_id: string;
  slug: string;
  name: string;
  profile_type: string;
  bio: string;
  avatar_url: string | null;
  cover_url: string | null;
  district: string | null;
  town: string | null;
  area: string | null;
  verified: string;
  is_featured: boolean;
};

export type BrowseService = {
  id: string;
  profile_id: string;
  title: string | null;
  category_slug?: string | null;
  subcategory?: string | null;
  is_primary: boolean;
  price_type: string | null;
  price_fixed_ugx: number | null;
  price_min_ugx: number | null;
  price_max_ugx: number | null;
  price_currency: string | null;
  photos?: string[];
  media_urls?: string[];
  created_at?: string;
};

export type Listing = {
  key: string;
  serviceId: string; // id used for /service/$id
  title: string;
  provider: string;
  providerAvatar: string | null;
  verified: boolean;
  featured: boolean;
  boosted: boolean;
  location: string;
  district: string | null;
  categorySlug: string | null;
  subcategory: string | null;
  categoryName: string;
  cover: string | null;
  price: number | null;
  priceUnit: string | null;
  priceLabel: string;
  bio: string;
  profile: BrowseProfile;
  service?: BrowseService;
};

export const CATEGORY_ALIASES: Record<string, string[]> = {
  "home-repair": ["home-repair", "household", "construction", "solar", "security"],
  cleaning: ["cleaning", "laundry"],
  "real-estate": ["real-estate"],
  beauty: ["beauty", "fashion"],
  transport: ["transport", "automotive"],
  automotive: ["automotive"],
  education: ["education"],
  events: ["events"],
  food: ["food"],
  digital: ["digital", "business"],
  health: ["health"],
  agriculture: ["agriculture"],
};

export function formatUgx(n: number) {
  return `UGX ${Math.round(n).toLocaleString("en-US")}`;
}

function unitFor(t: string | null | undefined) {
  if (!t) return null;
  if (t === "hourly") return "/ hr";
  if (t === "daily") return "/ day";
  if (t === "per_visit" || t === "visit") return "/ visit";
  return null;
}

export function toListing(p: BrowseProfile, s: BrowseService | undefined, boosted: (id: string) => boolean): Listing {
  const price = s ? s.price_fixed_ugx || s.price_min_ugx || null : null;
  const fromPrefix = s && s.price_type === "starting_from" ? "From " : "";
  const unit = unitFor(s?.price_type);
  const cat = categories.find((c) => c.slug === (s?.category_slug || p.profile_type));
  return {
    key: s?.id || p.id,
    serviceId: s?.id || p.id,
    title: s?.title || `${p.name}`,
    provider: p.name,
    providerAvatar: p.avatar_url,
    verified: p.verified === "verified" || p.verified === "featured",
    featured: !!p.is_featured || p.verified === "featured",
    boosted: !!p.is_featured || (s ? boosted(s.id) : false) || boosted(p.id),
    location: [p.area, p.town].filter(Boolean).join(", ") || p.district || "Uganda",
    district: p.district,
    categorySlug: s?.category_slug || p.profile_type || null,
    subcategory: s?.subcategory || null,
    categoryName: cat?.name || "Service",
    cover: s?.photos?.[0] || s?.media_urls?.[0] || p.cover_url || p.avatar_url || null,
    price,
    priceUnit: unit,
    priceLabel: price ? `${fromPrefix}${formatUgx(price)}` : "Contact for price",
    bio: p.bio || "",
    profile: p,
    service: s,
  };
}

/** Loads every listing once and exposes them with boosted flags resolved. */
export function useListings() {
  const [profiles, setProfiles] = useState<BrowseProfile[]>([]);
  const [services, setServices] = useState<BrowseService[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const boostedSvc = useBoostedSet("profile_service", ["boost_profile"]);
  const boostedProfile = useBoostedSet("public_profile", ["boost_profile"]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const res = await apiClient<{ data: { profiles: BrowseProfile[]; services: BrowseService[] } }>("/profiles/browse");
        if (cancelled) return;
        setProfiles(res.data.profiles || []);
        setServices(res.data.services || []);
        setError(null);
      } catch (err) {
        console.error("Failed to load listings:", err);
        if (!cancelled) setError("We couldn’t load services. Check your connection and try again.");
      }
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const listings = useMemo(() => {
    const byProfile: Record<string, BrowseService[]> = {};
    for (const s of services) (byProfile[s.profile_id] ||= []).push(s);
    const isBoosted = (id: string) => boostedSvc.has(id) || boostedProfile.has(id);
    const out: Listing[] = [];
    for (const p of profiles) {
      const svcs = byProfile[p.id] ?? [];
      if (svcs.length) for (const s of svcs) out.push(toListing(p, s, isBoosted));
      else out.push(toListing(p, undefined, isBoosted));
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profiles, services, boostedSvc.ids, boostedProfile.ids]);

  return { listings, loading, error };
}

export function matchesCategory(l: Listing, slug: string) {
  const allowed = new Set([slug, ...(CATEGORY_ALIASES[slug] || [])]);
  return (l.categorySlug && allowed.has(l.categorySlug)) || l.profile.profile_type === slug;
}

export function matchesSearch(l: Listing, term: string) {
  const t = term.trim().toLowerCase();
  if (!t) return true;
  return [l.title, l.provider, l.bio, l.categoryName, l.subcategory || "", l.location].some((x) => x.toLowerCase().includes(t));
}

export type SortKey = "popular" | "rated" | "recent" | "price_asc";
export function sortListings(list: Listing[], sort: SortKey) {
  const arr = list.slice();
  if (sort === "price_asc") arr.sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity));
  else if (sort === "recent") arr.sort((a, b) => (b.service?.created_at || "").localeCompare(a.service?.created_at || ""));
  else arr.sort((a, b) => Number(b.boosted) - Number(a.boosted) || Number(b.verified) - Number(a.verified));
  return arr;
}

/* ---------- Cards ---------- */

function Cover({ src, alt, className }: { src: string | null; alt: string; className?: string }) {
  const [err, setErr] = useState(false);
  if (!src || err) {
    return (
      <div className={cn("flex items-center justify-center bg-[#E9E9EE]", className)}>
        <span className="text-2xl font-bold uppercase text-black/20">{alt.slice(0, 2)}</span>
      </div>
    );
  }
  return <img src={src} alt="" loading="lazy" onError={() => setErr(true)} className={cn("object-cover", className)} />;
}

export function VerifiedTick({ className }: { className?: string }) {
  return <BadgeCheck aria-label="Verified" className={cn("h-3.5 w-3.5 shrink-0 text-green", className)} />;
}

export function BoostedBadge({ small }: { small?: boolean }) {
  return (
    <span className={cn("flex items-center gap-0.5 rounded-lg bg-[rgba(232,89,12,0.94)] font-bold text-white", small ? "px-1.5 py-0.5 text-[10px]" : "px-2 py-1 text-[11px]")}>
      <Zap className={small ? "h-2.5 w-2.5" : "h-3 w-3"} />
      Boosted
    </span>
  );
}

export function SaveHeart({ saved, onToggle }: { saved?: boolean; onToggle?: () => void }) {
  return (
    <button
      type="button"
      aria-label={saved ? "Remove from saved" : "Save"}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onToggle?.();
      }}
      className="tg-glass-light absolute right-2 top-2 flex h-[30px] w-[30px] items-center justify-center rounded-full text-navy"
    >
      <Heart className={cn("h-4 w-4", saved && "fill-[#E8590C] text-[#E8590C]")} />
    </button>
  );
}

/** Two-column grid tile (Suggested, All services, Category). */
export function ServiceTile({ l, saved, onToggleSave }: { l: Listing; saved?: boolean; onToggleSave?: () => void }) {
  return (
    <Link to="/service/$id" params={{ id: l.serviceId }} className="flex flex-col overflow-hidden rounded-2xl bg-white text-inherit transition-transform active:scale-[0.98]">
      <span className="relative block h-[112px] md:h-[170px]">
        <Cover src={l.cover} alt={l.title} className="h-full w-full" />
        {l.boosted ? (
          <span className="absolute left-2 top-2">
            <BoostedBadge small />
          </span>
        ) : null}
        <SaveHeart saved={saved} onToggle={onToggleSave} />
      </span>
      <span className="flex flex-col gap-0.5 px-3 pb-3 pt-2.5 md:p-3.5">
        <span className="truncate text-[15px] font-semibold tracking-[-0.01em] md:text-[17px]">{l.title}</span>
        <span className="flex items-center gap-1 truncate text-[12px] text-muted-foreground md:text-[14px]">
          <span className="truncate">{l.provider}</span>
          {l.verified ? <VerifiedTick /> : null}
        </span>
        <span className="truncate text-[12px] text-muted-foreground md:text-[14px]">{l.location}</span>
        <span className="mt-1 text-[13px] font-bold text-navy md:text-[15px]">
          {l.priceLabel}
          {l.price && l.priceUnit ? <span className="font-normal text-muted-foreground"> {l.priceUnit}</span> : null}
        </span>
      </span>
    </Link>
  );
}

/** Row inside a grouped list (Popular services on mobile). */
export function ServiceRowItem({ l }: { l: Listing }) {
  return (
    <Link to="/service/$id" params={{ id: l.serviceId }} className="tg-row hover:bg-black/[0.02]">
      <Cover src={l.cover} alt={l.title} className="h-16 w-16 shrink-0 rounded-xl" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[16px] font-semibold">{l.title}</span>
        <span className="mt-0.5 flex items-center gap-1 text-[13px] text-muted-foreground">
          <span className="truncate">{l.provider}</span>
          {l.verified ? <VerifiedTick /> : null}
        </span>
        <span className="mt-0.5 block truncate text-[13px] font-semibold text-navy">
          {l.priceLabel}
          <span className="font-normal text-muted-foreground">
            {l.price && l.priceUnit ? ` ${l.priceUnit}` : ""} · {l.location}
          </span>
        </span>
      </span>
      <ChevronRight className="h-[18px] w-[18px] text-[#A1A1AA]" />
    </Link>
  );
}

/** Wide card used in the Sponsored carousel. */
export function SponsoredCard({ l }: { l: Listing }) {
  return (
    <Link
      to="/service/$id"
      params={{ id: l.serviceId }}
      className="flex w-[272px] shrink-0 snap-start flex-col overflow-hidden rounded-[18px] bg-white text-inherit shadow-[0_6px_18px_rgba(11,31,58,0.08)]"
    >
      <span className="relative block h-[140px]">
        <Cover src={l.cover} alt={l.title} className="h-full w-full" />
        <span className="absolute left-2.5 top-2.5">
          <BoostedBadge />
        </span>
      </span>
      <span className="flex flex-col gap-0.5 px-3.5 pb-3.5 pt-3">
        <span className="truncate text-[16px] font-semibold tracking-[-0.01em]">{l.title}</span>
        <span className="flex items-center gap-1 text-[13px] text-muted-foreground">
          {l.provider}
          {l.verified ? <VerifiedTick /> : null}
        </span>
        <span className="mt-1 flex items-baseline justify-between gap-2">
          <span className="text-[14px] font-bold text-navy">
            {l.priceLabel}
            {l.price && l.priceUnit ? <span className="font-normal text-muted-foreground"> {l.priceUnit}</span> : null}
          </span>
          <span className="truncate text-[12px] text-muted-foreground">{l.location}</span>
        </span>
      </span>
    </Link>
  );
}

/** Large image hero card ("Near you"). */
export function FeatureHeroCard({ l, className }: { l: Listing; className?: string }) {
  return (
    <Link
      to="/service/$id"
      params={{ id: l.serviceId }}
      className={cn("relative block h-[188px] overflow-hidden rounded-[20px] text-white shadow-[0_8px_24px_rgba(11,31,58,0.14)]", className)}
    >
      <Cover src={l.cover} alt={l.title} className="h-full w-full" />
      <span className="absolute inset-0 bg-[linear-gradient(180deg,rgba(11,31,58,0)_35%,rgba(11,31,58,0.88)_100%)]" />
      {l.boosted ? (
        <span className="absolute left-3 top-3 flex items-center gap-1 rounded-[14px] bg-white/20 px-2.5 py-1 text-[12px] font-bold backdrop-blur-xl">
          <Zap className="h-3 w-3" />
          Boosted
        </span>
      ) : null}
      <span className="absolute inset-x-4 bottom-3.5">
        <span className="block text-[19px] font-bold tracking-[-0.01em]">{l.title}</span>
        <span className="mt-1 flex items-center gap-1 text-[13px] font-medium opacity-90">
          <MapPin className="h-3.5 w-3.5" />
          {l.provider} · {l.location}
        </span>
      </span>
    </Link>
  );
}

/** Desktop wide featured card. */
export function FeatureWideCard({ l }: { l: Listing }) {
  return (
    <Link to="/service/$id" params={{ id: l.serviceId }} className="flex flex-wrap overflow-hidden rounded-[22px] bg-white text-inherit shadow-[0_10px_30px_rgba(11,31,58,0.08)]">
      <Cover src={l.cover} alt={l.title} className="h-[280px] min-w-0 flex-[1_1_320px]" />
      <span className="flex min-w-0 flex-[1_1_320px] flex-col gap-2.5 p-7">
        {l.boosted ? <span className="tg-pill self-start bg-orange-soft text-[#9A3412]"><Zap className="h-3 w-3" />Boosted · Near you</span> : null}
        <span className="text-[28px] font-bold leading-tight tracking-[-0.02em] text-navy">{l.title}</span>
        <span className="flex items-center gap-1.5 text-[15px] text-[#3A3F47]">
          {l.provider} {l.verified ? <VerifiedTick className="h-4 w-4" /> : null} · {l.location}
        </span>
        {l.bio ? <span className="line-clamp-2 text-[15px] text-muted-foreground">{l.bio}</span> : null}
        <span className="mt-auto flex items-center justify-between gap-3">
          <span className="text-[20px] font-bold text-navy">
            {l.priceLabel}
            {l.price && l.priceUnit ? <span className="text-[15px] font-medium text-muted-foreground"> {l.priceUnit}</span> : null}
          </span>
          <span className="tg-btn h-11 text-[15px]">View service</span>
        </span>
      </span>
    </Link>
  );
}

/** Saved-services state kept on the device (no account round-trip needed to heart). */
export function useSavedServices() {
  const KEY = "tg_saved_services";
  const [saved, setSaved] = useState<Set<string>>(() => {
    if (typeof window === "undefined") return new Set();
    try {
      return new Set(JSON.parse(localStorage.getItem(KEY) || "[]"));
    } catch {
      return new Set();
    }
  });
  const toggle = (id: string) => {
    setSaved((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      try {
        localStorage.setItem(KEY, JSON.stringify(Array.from(next)));
      } catch {
        /* storage unavailable */
      }
      return next;
    });
  };
  return { has: (id: string) => saved.has(id), toggle };
}
