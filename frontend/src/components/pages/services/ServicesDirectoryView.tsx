/**
 * Marketplace views (redesign): Home, All services and Category pages,
 * each with a mobile layout and a desktop directory layout.
 */
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  MapPin,
  Search,
  SlidersHorizontal,
  Plus,
  Wrench,
  Sparkles,
  Building2,
  Scissors,
  Truck,
  Car,
  GraduationCap,
  Camera,
  ChefHat,
  Laptop,
  HeartPulse,
  Sprout,
  MoreHorizontal,
} from "lucide-react";
import { categories, getCategory } from "@/data/categories";
import { useAuth } from "@/hooks/use-auth";
import { useUserLocation } from "@/hooks/use-user-location";
import { filterByRadius, sortByProximity } from "@/lib/location";
import { listSkillHref } from "@/lib/cta";
import { MessagesIconLink } from "@/components/Header";
import { NotificationsBell } from "@/components/NotificationsBell";
import { BackBar, Chip, ChipRow, EmptyCard, GroupList, SectionHeader, SkeletonBlock, Switch } from "@/components/tg";
import {
  FeatureHeroCard,
  FeatureWideCard,
  type Listing,
  matchesCategory,
  matchesSearch,
  mixListings,
  ServiceRowItem,
  ServiceTile,
  sortListings,
  type SortKey,
  SponsoredCard,
  useListings,
  useSavedServices,
} from "@/components/tg/listings";
import { cn } from "@/lib/utils";
import { PostServicePrompt } from "@/components/PostServicePrompt";

export const CATEGORY_ICONS: Record<string, any> = {
  Wrench,
  Sparkles,
  Building2,
  Scissors,
  Truck,
  Car,
  GraduationCap,
  Camera,
  ChefHat,
  Laptop,
  HeartPulse,
  Sprout,
  MoreHorizontal,
};

/** Short label for chips (first part of the category name). */
export function shortCategoryName(name: string) {
  return name.split(/,|&/)[0].trim();
}

const SORTS: { value: SortKey; label: string }[] = [
  { value: "popular", label: "Most popular" },
  { value: "recent", label: "Newly added" },
  { value: "price_asc", label: "Price: low to high" },
];

const RADII: { label: string; km: number | null }[] = [
  { label: "2 km", km: 2 },
  { label: "5 km", km: 5 },
  { label: "10 km", km: 10 },
  { label: "Any", km: null },
];

type Mode = "home" | "all" | "category";

export function ServicesDirectoryView({ mode: modeProp, categorySlug: catProp }: { mode?: Mode; categorySlug?: string } = {}) {
  const { user } = useAuth();
  const location = useLocation();
  const nav = useNavigate();
  const { location: userLoc, requestBrowserLocation } = useUserLocation();
  const search = (location.search || {}) as Record<string, string | undefined>;

  const categorySlug = catProp || search.category || undefined;
  const mode: Mode = categorySlug ? "category" : modeProp || "home";
  const category = categorySlug ? getCategory(categorySlug) : undefined;

  const { listings, loading, error } = useListings();
  const saved = useSavedServices();

  const [q, setQ] = useState(search.q || "");
  const [sort, setSort] = useState<SortKey>("popular");
  const [radiusKm, setRadiusKm] = useState<number | null>(null);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [pricedOnly, setPricedOnly] = useState(false);
  const [sub, setSub] = useState<string | null>(null);
  const [chipCat, setChipCat] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [visible, setVisible] = useState(20);
  const [suggestVisible, setSuggestVisible] = useState(10);
  // Rotates "Near you" and "Popular services" every 5 seconds (paused while the tab is hidden).
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") setTick((t) => t + 1);
    }, 5000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (search.q !== undefined) setQ(search.q || "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search.q]);
  useEffect(() => {
    setSub(null);
    setVisible(20);
  }, [categorySlug]);

  const locate = (l: Listing) => ({ district: l.profile.district, town: l.profile.town, area: l.profile.area });

  const filtered = useMemo(() => {
    let list = listings;
    const activeCat = categorySlug || chipCat;
    if (activeCat) list = list.filter((l) => matchesCategory(l, activeCat));
    if (sub) {
      const s = sub.toLowerCase();
      list = list.filter((l) => (l.subcategory || "").toLowerCase() === s || l.title.toLowerCase().includes(s.replace(/s$/, "")));
    }
    if (q.trim()) list = list.filter((l) => matchesSearch(l, q));
    const where = (search.where || "").trim().toLowerCase();
    if (where) list = list.filter((l) => `${l.location} ${l.profile.district || ""}`.toLowerCase().includes(where));
    if (verifiedOnly) list = list.filter((l) => l.verified);
    if (pricedOnly) list = list.filter((l) => !!l.price);
    list = filterByRadius(list, userLoc, locate, radiusKm);
    list = sortListings(list, sort);
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listings, categorySlug, chipCat, sub, q, verifiedOnly, pricedOnly, radiusKm, sort, userLoc, mode, search.where]);

  const near = useMemo(() => {
    let base: Listing[];
    if (!userLoc) base = mixListings(listings);
    else {
      const within = filterByRadius(listings, userLoc, locate, radiusKm ?? 10);
      base = sortByProximity(within.length ? within : listings, userLoc, locate);
    }
    // One card per provider so the rotation shows different people.
    const seen = new Set<string>();
    return base.filter((l) => (seen.has(l.profile.id) ? false : (seen.add(l.profile.id), true)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listings, userLoc, radiusKm]);

  const boosted = useMemo(() => filtered.filter((l) => l.boosted), [filtered]);
  const locLabel = userLoc ? [userLoc.area || userLoc.town || userLoc.city, userLoc.district].filter(Boolean).join(", ") : "";

  const goSearch = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (mode === "home") nav({ to: "/services", search: { q: q.trim() } as never });
  };
  const openCategory = (slug: string) => nav({ to: "/categories/$slug", params: { slug } });

  /* ---------------- MOBILE ---------------- */

  const mobileHome = () => {
    const nearPool = near.slice(0, 8);
    const hero = nearPool.length ? nearPool[tick % nearPool.length] : undefined;
    // Popular is fixed while the app is open; it reshuffles on each refresh/new load (see mixListings).
    const popular = filtered.slice(0, 3);
    const used = new Set(popular.map((p) => p.key));
    const sponsored = boosted.slice(0, 8);
    const allSuggested = filtered.filter((l) => !used.has(l.key));
    const suggested = allSuggested.slice(0, suggestVisible);
    return (
      <div className="md:hidden">
        <div className="flex flex-col gap-3.5 px-4 pt-5">
          <div className="flex items-center justify-between">
            <button type="button" onClick={() => requestBrowserLocation()} className="flex items-center gap-1 text-[13px] font-semibold text-muted-foreground">
              <MapPin className="h-4 w-4 text-orange" />
              {locLabel || "Set your location"}
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
            {user ? (
              <div className="flex gap-2">
                <MessagesIconLink />
                <NotificationsBell />
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <Link to="/login" className="flex h-9 items-center px-2 text-[15px] font-semibold text-navy">Log in</Link>
                <Link to="/login" search={{ tab: "signup" } as never} className="tg-btn h-9 rounded-full px-3.5 text-[14px]">Join free</Link>
              </div>
            )}
          </div>
          <h1 className="tg-title">
            Find trusted
            <br />
            help nearby
          </h1>
          <form onSubmit={goSearch} className="tg-search" role="search">
            <Search className="h-[18px] w-[18px]" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Plumber, tutor, cleaner…" aria-label="Search services" />
          </form>
        </div>
        <ChipRow className="pt-3.5">
          <Chip active onClick={() => nav({ to: "/services" })}>All</Chip>
          {categories.slice(0, 6).map((c) => (
            <Chip key={c.slug} onClick={() => openCategory(c.slug)}>
              {shortCategoryName(c.name)}
            </Chip>
          ))}
        </ChipRow>

        {loading ? (
          <div className="space-y-3 px-4 pt-6">
            <SkeletonBlock className="h-[188px]" />
            <SkeletonBlock className="h-[200px]" />
          </div>
        ) : error ? (
          <div className="px-4 pt-6"><EmptyCard title="Couldn’t load services" sub={error} /></div>
        ) : listings.length === 0 ? (
          <div className="px-4 pt-6">
            <EmptyCard title="No services yet" sub="Be the first to list a service in your area." action={<Link to={listSkillHref(user) as never} className="tg-btn h-11 text-[15px]">List your service</Link>} />
          </div>
        ) : (
          <>
            {hero ? (
              <>
                <div className="flex items-baseline justify-between px-4 pb-2.5 pt-5">
                  <h2 className="tg-h2">Near you</h2>
                  <span className="flex items-center gap-1.5 text-[15px] font-medium">
                    {userLoc ? <span className="tg-pill bg-orange-soft text-[13px] font-semibold text-[#9A3412]">Within {radiusKm ?? 10} km</span> : null}
                    <Link to="/services" className="text-orange-ink">See all</Link>
                  </span>
                </div>
                <div className="px-4"><SlideRotator items={nearPool} index={tick} render={(l) => <FeatureHeroCard l={l} />} /></div>
              </>
            ) : null}

            {sponsored.length ? (
              <>
                <SectionHeader title="Sponsored" sub="Boosted listings from providers near you" action={{ label: "See all", to: "/services" }} className="pt-6" />
                <div className="scrollbar-none flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 [scroll-padding-left:16px]">
                  {sponsored.map((l) => <SponsoredCard key={l.key} l={l} />)}
                </div>
              </>
            ) : null}

            {popular.length ? (
              <>
                <SectionHeader title="Popular services" action={{ label: "See all", to: "/services" }} className="pt-6" />
                <div className="px-4">
                  <GroupList>{popular.map((l) => <ServiceRowItem key={l.key} l={l} />)}</GroupList>
                </div>
              </>
            ) : null}

            {suggested.length ? (
              <>
                <SectionHeader title="Suggested for you" sub="Based on your area and recent searches" action={{ label: "See all", to: "/services" }} className="pt-6" />
                <div className="grid grid-cols-2 gap-3 px-4">
                  {suggested.map((l) => <ServiceTile key={l.key} l={l} saved={saved.has(l.serviceId)} onToggleSave={() => saved.toggle(l.serviceId)} />)}
                </div>
                {allSuggested.length > suggestVisible ? (
                  <AutoLoadMore onLoad={() => setSuggestVisible((v) => v + 10)} />
                ) : null}
              </>
            ) : null}
          </>
        )}
        <div className="h-6" />
      </div>
    );
  };

  const subcats = category?.subcategories || [];
  const CatIcon = category ? CATEGORY_ICONS[category.icon] || MoreHorizontal : MoreHorizontal;

  const mobileList = () => (
    <div className="md:hidden">
      {mode === "category" ? (
        <>
          <BackBar to="/categories" label="Categories" />
          <div className="flex items-center gap-3.5 px-4 pt-2">
            <span className="flex h-[60px] w-[60px] shrink-0 items-center justify-center rounded-[18px] bg-orange-soft text-orange-ink">
              <CatIcon className="h-7 w-7" />
            </span>
            <h1 className="text-[28px] font-bold leading-[1.1] tracking-[-0.022em] text-navy">{category?.name || "Category"}</h1>
          </div>
          {category?.blurb ? <p className="mx-4 mt-2.5 text-[15px] leading-relaxed text-[#3A3F47]">{category.blurb}</p> : null}
          <div className="px-4 pt-3">
            <div className="tg-search">
              <Search className="h-[18px] w-[18px]" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search in this category" aria-label="Search in this category" />
            </div>
          </div>
          <ChipRow className="pt-3.5">
            <Chip active={!sub} onClick={() => setSub(null)}>All</Chip>
            {subcats.map((s) => (
              <Chip key={s} active={sub === s} onClick={() => setSub(sub === s ? null : s)}>{s}</Chip>
            ))}
          </ChipRow>
        </>
      ) : (
        <>
          <BackBar to="/" label="Home" />
          <div className="flex flex-col gap-3 px-4 pt-0.5">
            <h1 className="tg-title">All services</h1>
            <div className="tg-search">
              <Search className="h-[18px] w-[18px]" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search services or providers" aria-label="Search services" />
            </div>
          </div>
          <ChipRow className="pt-3.5">
            <Chip active={!chipCat} onClick={() => setChipCat(null)}>All</Chip>
            {categories.map((c) => (
              <Chip key={c.slug} active={chipCat === c.slug} onClick={() => setChipCat(chipCat === c.slug ? null : c.slug)}>
                {shortCategoryName(c.name)}
              </Chip>
            ))}
          </ChipRow>
        </>
      )}

      <div className="flex items-center justify-between gap-2 px-4 pb-2.5 pt-4">
        <span className="truncate text-[14px] text-muted-foreground">
          {loading ? "Loading…" : `${filtered.length} ${filtered.length === 1 ? "service" : "services"}${locLabel && radiusKm ? ` near ${locLabel.split(",")[0]}` : ""}`}
        </span>
        <div className="flex shrink-0 gap-2">
          <label className="relative">
            <span className="sr-only">Sort by</span>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as SortKey)}
              className="h-8 appearance-none rounded-full bg-white pl-3 pr-7 text-[13px] font-semibold text-navy shadow-[0_0_0_0.5px_rgba(60,60,67,0.18)]"
            >
              {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-navy" />
          </label>
          <button
            type="button"
            aria-label="Filters"
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen((v) => !v)}
            className={cn("flex h-8 w-8 items-center justify-center rounded-full bg-white text-navy shadow-[0_0_0_0.5px_rgba(60,60,67,0.18)]", filtersOpen && "bg-navy text-white")}
          >
            <SlidersHorizontal className="h-4 w-4" />
          </button>
        </div>
      </div>
      {filtersOpen ? <div className="px-4 pb-3">{FilterPanel()}</div> : null}

      <div className="px-4">
        {loading ? (
          <div className="grid grid-cols-2 gap-3">{[0, 1, 2, 3].map((i) => <SkeletonBlock key={i} className="h-[210px]" />)}</div>
        ) : filtered.length === 0 ? (
          <EmptyCard title="No services match" sub="Try another search or clear your filters." action={<button className="tg-btn-2 h-10 text-[15px]" onClick={clearFilters}>Clear filters</button>} />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3">
              {filtered.slice(0, visible).map((l) => (
                <ServiceTile key={l.key} l={l} saved={saved.has(l.serviceId)} onToggleSave={() => saved.toggle(l.serviceId)} />
              ))}
            </div>
            {filtered.length > visible ? (
              <button type="button" className="tg-btn-2 mt-3.5 w-full" onClick={() => setVisible((v) => v + 20)}>Load more services</button>
            ) : null}
          </>
        )}
      </div>
      <div className="h-6" />
    </div>
  );

  function clearFilters() {
    setQ("");
    setSub(null);
    setChipCat(null);
    setVerifiedOnly(false);
    setPricedOnly(false);
    setRadiusKm(null);
  }

  /* ---------------- SHARED FILTERS ---------------- */

  function FilterPanel() {
    return (
      <div className="flex flex-col gap-3.5">
        <div className="tg-card p-4">
          <div className="text-[13px] font-bold uppercase tracking-[0.04em] text-muted-foreground">Distance</div>
          <div className="mt-2.5 grid grid-cols-4 gap-1 rounded-[10px] bg-[rgba(118,118,128,0.12)] p-0.5" role="radiogroup" aria-label="Distance">
            {RADII.map((r) => (
              <button
                key={r.label}
                type="button"
                role="radio"
                aria-checked={radiusKm === r.km}
                onClick={() => setRadiusKm(r.km)}
                className={cn("h-[30px] rounded-lg text-[13px]", radiusKm === r.km ? "bg-white font-semibold shadow-[0_2px_6px_rgba(0,0,0,0.08)]" : "")}
              >
                {r.label}
              </button>
            ))}
          </div>
          {!userLoc ? (
            <button type="button" onClick={() => requestBrowserLocation()} className="mt-2 text-[13px] font-semibold text-orange-ink">
              Use my location
            </button>
          ) : null}
        </div>
        <div className="tg-card py-2">
          <div className="px-4 py-2 text-[13px] font-bold uppercase tracking-[0.04em] text-muted-foreground">Filters</div>
          <div className="tg-row py-2.5">
            <span className="flex-1 text-[15px]">Verified providers only</span>
            <Switch checked={verifiedOnly} onChange={setVerifiedOnly} label="Verified providers only" />
          </div>
          <div className="tg-sep ml-4" />
          <div className="tg-row py-2.5">
            <span className="flex-1 text-[15px]">Shows a price</span>
            <Switch checked={pricedOnly} onChange={setPricedOnly} label="Shows a price" />
          </div>
        </div>
      </div>
    );
  }

  /* ---------------- DESKTOP ---------------- */

  const desktop = () => {
    const featuredPool = mode === "home" ? (userLoc ? near : filtered).slice(0, 8) : [];
    const featured = featuredPool.length ? featuredPool[tick % featuredPool.length] : undefined;
    const grid = filtered;
    const activeChip = categorySlug || chipCat;
    return (
      <main className="mx-auto hidden w-full max-w-[1320px] px-6 pb-16 pt-8 md:block">
        {mode === "category" ? (
          <nav aria-label="Breadcrumb" className="mb-3 flex items-center gap-1.5 text-[14px] text-muted-foreground">
            <Link to="/services" className="text-orange-ink">Services</Link>›<Link to="/categories" className="text-orange-ink">Categories</Link>›<span>{category?.name}</span>
          </nav>
        ) : null}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            {locLabel ? (
              <div className="flex items-center gap-1.5 text-[14px] font-semibold text-muted-foreground">
                <MapPin className="h-4 w-4 text-orange" />
                {locLabel}
              </div>
            ) : null}
            <h1 className="mt-1.5 text-[44px] font-bold leading-[1.04] tracking-[-0.03em] text-navy">
              {mode === "category" ? category?.name || "Category" : mode === "all" ? "All services" : "Find trusted help nearby"}
            </h1>
            <p className="mt-2 text-[17px] text-muted-foreground">
              {mode === "category" ? category?.blurb : "Verified providers for home repair, cleaning, beauty, transport and more."}
            </p>
          </div>
          <label className="flex h-10 items-center gap-2 rounded-xl bg-white px-3 text-[14px] text-muted-foreground shadow-[0_0_0_0.5px_rgba(60,60,67,0.2)]">
            Sort by
            <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} className="bg-transparent text-[14px] font-semibold text-navy outline-none">
              {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </label>
        </div>

        <div className="mt-6 flex flex-wrap gap-2">
          {mode === "category" ? (
            <>
              <Chip active={!sub} onClick={() => setSub(null)}>All</Chip>
              {subcats.map((s) => <Chip key={s} active={sub === s} onClick={() => setSub(sub === s ? null : s)}>{s}</Chip>)}
            </>
          ) : (
            <>
              <Chip active={!activeChip} onClick={() => setChipCat(null)}>All</Chip>
              {categories.slice(0, 12).map((c) => (
                <Chip key={c.slug} active={activeChip === c.slug} onClick={() => (mode === "home" ? openCategory(c.slug) : setChipCat(chipCat === c.slug ? null : c.slug))}>
                  {shortCategoryName(c.name)}
                </Chip>
              ))}
            </>
          )}
        </div>

        <div className="mt-7 flex flex-wrap items-start gap-7">
          <aside className="flex max-w-[280px] flex-[1_1_240px] flex-col gap-3.5">
            <div className="tg-search bg-white shadow-[0_0_0_0.5px_rgba(60,60,67,0.2)]">
              <Search className="h-[18px] w-[18px]" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or skill" aria-label="Search" className="!text-[15px]" />
            </div>
            {FilterPanel()}
            <div className="rounded-2xl bg-navy p-[18px] text-white">
              <div className="text-[18px] font-bold tracking-[-0.01em]">Have a skill?</div>
              <p className="mb-3.5 mt-1.5 text-[14px] leading-relaxed text-white/80">List your service free and get matched with requests near you.</p>
              <Link to={listSkillHref(user) as never} className="tg-btn h-10 w-full text-[15px]">
                <Plus className="h-4 w-4" /> List your service
              </Link>
            </div>
          </aside>

          <section className="min-w-0 flex-[999_1_560px]">
            {loading ? (
              <div className="grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-5">{[0, 1, 2, 3, 4, 5].map((i) => <SkeletonBlock key={i} className="h-[280px]" />)}</div>
            ) : error ? (
              <EmptyCard title="Couldn’t load services" sub={error} />
            ) : filtered.length === 0 ? (
              <EmptyCard title="No services match your search" sub="Try a different term or clear your filters." action={<button className="tg-btn-2 h-10 text-[15px]" onClick={clearFilters}>Clear filters</button>} />
            ) : (
              <>
                {featured ? <SlideRotator items={featuredPool} index={tick} render={(l) => <FeatureWideCard l={l} />} /> : null}
                <div className="mb-3.5 mt-8 flex items-baseline justify-between first:mt-0">
                  <h2 className="text-[26px] font-bold tracking-[-0.02em] text-navy">{mode === "home" ? "Popular services" : `${filtered.length} services`}</h2>
                  {radiusKm && userLoc ? <span className="text-[15px] text-muted-foreground">Showing results within {radiusKm} km</span> : null}
                </div>
                <div className="grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-5">
                  {grid.slice(0, visible).map((l) => (
                    <ServiceTile key={l.key} l={l} saved={saved.has(l.serviceId)} onToggleSave={() => saved.toggle(l.serviceId)} />
                  ))}
                </div>
                {grid.length > visible ? (
                  <div className="mt-6 flex justify-center">
                    <button type="button" className="tg-btn-2" onClick={() => setVisible((v) => v + 24)}>Load more services</button>
                  </div>
                ) : null}
              </>
            )}
          </section>
        </div>
      </main>
    );
  };

  return (
    <div className="min-h-screen bg-background">
      {mode === "home" ? mobileHome() : mobileList()}
      {desktop()}
      {mode === "home" ? <PostServicePrompt previewImages={listings.map((l) => l.cover).filter(Boolean).slice(0, 2)} locationLabel={locLabel} /> : null}
    </div>
  );
}

/** Loads the next batch automatically when it scrolls into view; the button is a fallback. */
function AutoLoadMore({ onLoad }: { onLoad: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const cb = useRef(onLoad);
  cb.current = onLoad;
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) cb.current();
    }, { rootMargin: "400px 0px" });
    io.observe(el);
    return () => io.disconnect();
  });
  return (
    <div ref={ref} className="px-4 pt-3.5">
      <button type="button" className="tg-btn-2 w-full" onClick={() => cb.current()}>Load more services</button>
    </div>
  );
}

/**
 * Shows one item at a time. When `index` moves on, the current card slides out to the
 * left while the next slides in from the right. Dots show where you are in the set.
 */
function SlideRotator({ items, index, render }: { items: Listing[]; index: number; render: (l: Listing) => React.ReactNode }) {
  const n = items.length;
  const cur = n ? items[((index % n) + n) % n] : undefined;
  const prevRef = useRef<Listing | undefined>(undefined);
  const [leaving, setLeaving] = useState<Listing | undefined>(undefined);
  useEffect(() => {
    const prev = prevRef.current;
    prevRef.current = cur;
    if (prev && cur && prev.key !== cur.key) {
      setLeaving(prev);
      const t = window.setTimeout(() => setLeaving(undefined), 520);
      return () => window.clearTimeout(t);
    }
  }, [cur?.key]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!cur) return null;
  const pos = ((index % n) + n) % n;
  return (
    <div>
      <div className="relative overflow-hidden rounded-[20px]">
        {leaving ? (
          <div key={`out-${leaving.key}`} aria-hidden className="tg-slide-out pointer-events-none absolute inset-0">{render(leaving)}</div>
        ) : null}
        <div key={`in-${cur.key}`} className={leaving ? "tg-slide-in" : undefined}>{render(cur)}</div>
      </div>
      {n > 1 ? (
        <div className="mt-2.5 flex justify-center gap-1.5" aria-hidden>
          {items.map((l, i) => (
            <span key={l.key} className={`h-1.5 rounded-full transition-all duration-300 ${i === pos ? "w-4 bg-orange" : "w-1.5 bg-black/15"}`} />
          ))}
        </div>
      ) : null}
    </div>
  );
}
