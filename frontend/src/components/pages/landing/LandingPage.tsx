import { Link, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Search, MapPin, ArrowRight, ShieldCheck, CheckCircle2, Star, Lock, MessageSquare } from "lucide-react";
import { categories } from "@/data/categories";
import { CATEGORY_ICONS } from "@/components/pages/services/ServicesDirectoryView";
import { Wordmark } from "@/components/tg";
import requestImg from "@/assets/hero-request-real.jpg";
import creativeImg from "@/assets/hero-creative-real.jpg";
import providersImg from "@/assets/hero-providers-real.jpg";
import propertyImg from "@/assets/hero-property-real.jpg";

const POPULAR = [
  { label: "Plumbers", slug: "home-repair" },
  { label: "Cleaners", slug: "cleaning" },
  { label: "Electricians", slug: "home-repair" },
  { label: "Tutors", slug: "education" },
];

const TINTS = [
  { bg: "#FFF1E8", fg: "#C2410C" },
  { bg: "#EEF2F8", fg: "#0B1F3A" },
  { bg: "#EAF6EE", fg: "#15803D" },
];

export function LandingPage() {
  const nav = useNavigate();
  const [what, setWhat] = useState("");
  const [where, setWhere] = useState("");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const search: Record<string, string> = {};
    if (what.trim()) search.q = what.trim();
    if (where.trim()) search.where = where.trim();
    nav({ to: "/services", search: search as never });
  };

  return (
    <div className="bg-[#F5F5F7] text-[#1C1C1E]">
      {/* Mobile top bar (desktop uses the site header) */}
      <div className="tg-glass sticky top-0 z-40 flex items-center justify-between border-b-[0.5px] border-[rgba(60,60,67,0.16)] px-4 py-2.5 md:hidden">
        <Link to="/" aria-label="Tuungane home"><Wordmark size={22} /></Link>
        <div className="flex items-center gap-2">
          <Link to="/login" className="flex h-9 items-center px-2 text-[15px] font-semibold text-navy">Log in</Link>
          <Link to="/login" search={{ tab: "signup" } as never} className="tg-btn h-9 rounded-full px-4 text-[15px]">Join free</Link>
        </div>
      </div>

      {/* Hero */}
      <section className="relative overflow-hidden bg-white">
        <div className="relative z-[2] mx-auto flex max-w-[860px] flex-col items-center px-5 pt-10 text-center md:px-6 md:pt-14">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-green-soft px-3 py-1.5 text-[13px] font-bold text-[#166534]">
            <ShieldCheck className="h-3.5 w-3.5" />Verified providers across Uganda
          </span>
          <h1 className="mt-[18px] text-[clamp(2.4rem,5.4vw,4.5rem)] font-extrabold leading-[1.02] tracking-[-0.035em] text-navy">
            Connect to <span className="text-orange-ink">opportunity.</span>
          </h1>
          <p className="mt-4 max-w-[40ch] text-[17px] leading-relaxed text-[#3A3F47] md:text-[19px]">
            Find services, post requests, and connect with trusted people near you.
          </p>
          <form onSubmit={submit} role="search"
            className="mt-6 flex w-full max-w-[640px] flex-wrap gap-1.5 rounded-[18px] bg-white p-1.5 text-left shadow-[0_0_0_0.5px_rgba(60,60,67,0.18),0_16px_40px_rgba(11,31,58,0.12)]">
            <label className="flex h-[52px] min-w-0 flex-[2_1_220px] items-center gap-2.5 px-3">
              <Search className="h-5 w-5 shrink-0 text-muted-foreground" />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-[11px] font-bold uppercase tracking-[0.04em] text-muted-foreground">What service do you need?</span>
                <input value={what} onChange={(e) => setWhat(e.target.value)} placeholder="Plumbing, cleaning, web design…"
                  className="w-full bg-transparent p-0 text-[16px] outline-none" />
              </span>
            </label>
            <label className="flex h-[52px] min-w-0 flex-[1_1_150px] items-center gap-2.5 px-3 sm:border-l-[0.5px] sm:border-[rgba(60,60,67,0.16)]">
              <MapPin className="h-5 w-5 shrink-0 text-muted-foreground" />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-[11px] font-bold uppercase tracking-[0.04em] text-muted-foreground">Where</span>
                <input value={where} onChange={(e) => setWhere(e.target.value)} placeholder="Kampala"
                  className="w-full min-w-0 bg-transparent p-0 text-[16px] outline-none" />
              </span>
            </label>
            <button type="submit" className="tg-btn h-[52px] flex-auto rounded-[14px] sm:flex-none">Search</button>
          </form>
          <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2">
            <span className="text-[14px] text-muted-foreground">Popular:</span>
            {POPULAR.map((p) => (
              <Link key={p.label} to="/categories/$slug" params={{ slug: p.slug }} className="tg-chip inline-flex h-8 items-center">{p.label}</Link>
            ))}
          </div>
        </div>
        <div className="relative z-[1] mt-7 w-full">
          <img src="/images/landing-hero.jpg" width={2160} height={2160}
            alt="Tuungane service providers — electrician, cleaner, tailor, mechanic, photographer and tutor standing together in Kampala"
            className="block h-[clamp(340px,44vw,760px)] w-full object-cover object-[center_58%]" fetchPriority="high" />
          <div className="absolute inset-x-0 bottom-6 flex justify-center px-4">
            <div className="flex items-center gap-3 rounded-[18px] bg-white/15 px-[18px] py-3 text-white backdrop-blur-xl backdrop-saturate-150">
              <div className="flex">
                {[["KP", "#E8590C"], ["SH", "#15803D"], ["SA", "#FFFFFF"]].map(([t, bg], i) => (
                  <span key={t} className={`grid h-[34px] w-[34px] place-items-center rounded-full text-[12px] font-bold shadow-[0_0_0_2px_#0B1F3A] ${i ? "-ml-2.5" : ""}`}
                    style={{ background: bg, color: bg === "#FFFFFF" ? "#0B1F3A" : "#fff" }}>{t}</span>
                ))}
              </div>
              <div className="text-[15px] leading-tight">
                <span className="font-bold">★★★★★ Rated by real customers</span><br />
                <span className="opacity-80">after completed jobs</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Audience cards */}
      <section className="mx-auto grid max-w-[1240px] gap-4 px-4 py-6 md:grid-cols-2 md:px-6">
        <Link to="/requests/new" className="flex items-center gap-5 rounded-3xl bg-white p-5 shadow-[0_0_0_0.5px_rgba(60,60,67,0.14)] md:p-6">
          <img src={requestImg} alt="A customer posting a service request from her phone" className="h-[96px] w-[96px] shrink-0 rounded-[18px] object-cover md:h-[110px] md:w-[110px]" />
          <span className="flex-1">
            <span className="block text-[13px] font-bold text-[#166534]">FOR CUSTOMERS</span>
            <span className="mt-1 block text-[22px] font-bold tracking-tight text-navy md:text-[24px]">Need help?</span>
            <span className="mt-1 block text-[15px] leading-snug text-[#3A3F47]">Tell providers what you need and get responses nearby.</span>
            <span className="mt-2.5 inline-flex items-center gap-1 text-[15px] font-semibold text-orange-ink">Post a request<ArrowRight className="h-4 w-4" /></span>
          </span>
        </Link>
        <Link to="/profiles/new" search={{ edit: undefined }} className="flex items-center gap-5 rounded-3xl bg-navy p-5 text-white md:p-6">
          <img src={creativeImg} alt="Creative and business service providers in a studio" className="h-[96px] w-[96px] shrink-0 rounded-[18px] object-cover md:h-[110px] md:w-[110px]" />
          <span className="flex-1">
            <span className="block text-[13px] font-bold text-[#FFB48A]">FOR PROVIDERS</span>
            <span className="mt-1 block text-[22px] font-bold tracking-tight md:text-[24px]">Offer a service on Tuungane</span>
            <span className="mt-1 block text-[15px] leading-snug text-white/80">Create a profile and grow your customer base.</span>
            <span className="mt-2.5 inline-flex items-center gap-1 text-[15px] font-semibold text-[#FFB48A]">List your service<ArrowRight className="h-4 w-4" /></span>
          </span>
        </Link>
      </section>

      {/* Categories */}
      <section className="mx-auto max-w-[1240px] px-4 pb-6 pt-10 md:px-6 md:pt-14">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-[28px] font-bold tracking-[-0.028em] text-navy md:text-[36px]">Browse by category</h2>
          <Link to="/categories" className="text-[16px] font-semibold text-orange-ink">All categories →</Link>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 md:gap-3.5">
          {categories.slice(0, 8).map((c, i) => {
            const Icon = CATEGORY_ICONS[c.icon] ?? Search;
            const tint = TINTS[i % TINTS.length];
            return (
              <Link key={c.slug} to="/categories/$slug" params={{ slug: c.slug }} className="tg-card flex flex-col gap-3 p-[18px] transition-transform active:scale-[0.98]">
                <span className="grid h-11 w-11 place-items-center rounded-xl" style={{ background: tint.bg, color: tint.fg }}><Icon className="h-[22px] w-[22px]" /></span>
                <span className="text-[16px] font-semibold leading-snug">{c.name}</span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="mx-auto max-w-[1240px] scroll-mt-20 px-4 pb-6 pt-12 md:px-6 md:pt-16">
        <div className="text-center">
          <div className="text-[14px] font-bold tracking-[0.06em] text-orange-ink">HOW IT WORKS</div>
          <h2 className="mt-2 text-[28px] font-bold tracking-[-0.028em] text-navy md:text-[36px]">Get it done in three steps</h2>
        </div>
        <div className="mt-7 grid gap-4 md:grid-cols-3">
          {[
            { n: 1, bg: "#0B1F3A", t: "Book your service", d: "Search verified providers or post a request describing the job." },
            { n: 2, bg: "#E8590C", t: "Connect & confirm", d: "Chat, call or WhatsApp, agree the price and confirm the booking." },
            { n: 3, bg: "#15803D", t: "Enjoy the results", d: "Mark the job complete and leave a review to help others choose." },
          ].map((s) => (
            <div key={s.n} className="tg-card p-6">
              <span className="grid h-10 w-10 place-items-center rounded-full font-bold text-white" style={{ background: s.bg }}>{s.n}</span>
              <div className="mt-4 text-[20px] font-bold tracking-tight text-navy">{s.t}</div>
              <p className="mt-1.5 text-[15px] leading-relaxed text-muted-foreground">{s.d}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Photo cards */}
      <section className="mx-auto grid max-w-[1240px] gap-4 px-4 pb-6 pt-12 md:grid-cols-3 md:px-6 md:pt-14">
        {[
          { img: providersImg, alt: "A customer greeting a trusted local service provider at her doorstep", t: "Find trusted providers", d: "Compare options and connect with trusted people near you.", to: "/services" },
          { img: creativeImg, alt: "Photographer, marketer and designer in a studio", t: "Creative & business services", d: "Photographers, marketers, designers and business support.", to: "/categories/digital" },
          { img: propertyImg, alt: "Real estate agent holding house keys with advisors", t: "Property & professional services", d: "Real estate, financial and other trusted professionals.", to: "/categories/real-estate" },
        ].map((c) => (
          <Link key={c.t} to={c.to as never} className="relative block h-[300px] overflow-hidden rounded-3xl text-white md:h-[340px]">
            <img src={c.img} alt={c.alt} className="h-full w-full object-cover" loading="lazy" />
            <span className="absolute inset-0 bg-[linear-gradient(180deg,rgba(11,31,58,0)_40%,rgba(11,31,58,0.9))]" />
            <span className="absolute inset-x-5 bottom-5">
              <span className="block text-[22px] font-bold tracking-tight">{c.t}</span>
              <span className="mt-1 block text-[14px] opacity-90">{c.d}</span>
            </span>
          </Link>
        ))}
      </section>

      {/* Trust */}
      <section id="trust" className="mx-auto max-w-[1240px] scroll-mt-20 px-4 pb-6 pt-12 md:px-6 md:pt-16">
        <div className="grid gap-7 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: <CheckCircle2 className="h-[22px] w-[22px]" />, bg: "#EAF6EE", fg: "#15803D", t: "Verified providers", d: "Phone and identity badges show who has been checked." },
            { icon: <MessageSquare className="h-[22px] w-[22px]" />, bg: "#EEF2F8", fg: "#0B1F3A", t: "Talk before you book", d: "Chat in Tuungane, agree the price and confirm the job before anyone pays." },
            { icon: <Star className="h-[22px] w-[22px]" />, bg: "#FFF1E8", fg: "#C2410C", t: "Real reviews", d: "Ratings come from completed Tuungane services." },
            { icon: <Lock className="h-[22px] w-[22px]" />, bg: "#F3F4F6", fg: "#3A3F47", t: "Your number, your choice", d: "Control who can see your phone and how people reach you." },
          ].map((x) => (
            <div key={x.t}>
              <span className="grid h-11 w-11 place-items-center rounded-xl" style={{ background: x.bg, color: x.fg }}>{x.icon}</span>
              <div className="mt-3.5 text-[18px] font-bold text-navy">{x.t}</div>
              <p className="mt-1.5 text-[15px] leading-relaxed text-muted-foreground">{x.d}</p>
            </div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-[1240px] px-4 py-12 md:px-6 md:py-16">
        <div className="flex flex-wrap items-center justify-between gap-6 rounded-[32px] bg-navy p-8 text-white md:p-12">
          <div className="flex-[1_1_380px]">
            <h2 className="text-[32px] font-extrabold leading-[1.05] tracking-[-0.03em] md:text-[40px]">Grow your business.</h2>
            <p className="mt-2.5 text-[17px] leading-relaxed text-white/80">List your skill free, get matched with requests near you, and boost when you want more reach.</p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Link to="/profiles/new" search={{ edit: undefined }} className="tg-btn">List your service</Link>
            <Link to="/services" className="tg-btn-2 bg-white/10 text-white">Browse services</Link>
          </div>
        </div>
      </section>
    </div>
  );
}
