import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Gift, MapPin, Phone, Plus, Search, X } from "lucide-react";
import { apiClient } from "@/lib/api";
import { useAuth } from "@/hooks/use-auth";

/**
 * "Post a service" popup on the home screen.
 * - Visitors (not signed in): Post a service → create a free account, then land on the listing form.
 * - Members with no services yet: Post a service → the listing form.
 * Shows a few seconds after the home screen opens, at most once per visit,
 * and stays away for DISMISS_DAYS after "Not now" / close.
 */
const DISMISS_KEY = "tg_post_prompt_dismissed_at";
const SESSION_KEY = "tg_post_prompt_shown";
const DISMISS_DAYS = 3;
const DELAY_MS = 3500;
const LIST_URL = "/profiles/new";

function recentlyDismissed() {
  try {
    const at = Number(localStorage.getItem(DISMISS_KEY) || 0);
    return !!at && Date.now() - at < DISMISS_DAYS * 864e5;
  } catch {
    return false;
  }
}
function shownThisVisit() {
  try {
    return sessionStorage.getItem(SESSION_KEY) === "1";
  } catch {
    return false;
  }
}

export function PostServicePrompt({ previewImages = [], locationLabel }: { previewImages?: (string | null)[]; locationLabel?: string }) {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);

  // Members: only if they have no services. Shares the cache with My services / Boost.
  const { data: myServices, isSuccess } = useQuery({
    queryKey: ["my-services", user?.id],
    queryFn: async () => (await apiClient<{ data: unknown[] }>("/services/me")).data || [],
    enabled: !!user,
  });

  const eligible = !loading && (user ? isSuccess && (myServices?.length ?? 0) === 0 : true);

  useEffect(() => {
    if (!eligible || open || recentlyDismissed() || shownThisVisit()) return;
    const t = window.setTimeout(() => {
      if (document.visibilityState !== "visible" || recentlyDismissed()) return;
      try { sessionStorage.setItem(SESSION_KEY, "1"); } catch { /* ignore */ }
      setOpen(true);
    }, DELAY_MS);
    return () => window.clearTimeout(t);
  }, [eligible, open]);

  // Lock page scroll, move focus into the popup, close on Escape.
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialogRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") dismiss(); };
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", onKey); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const close = (after?: () => void) => {
    setLeaving(true);
    window.setTimeout(() => { setOpen(false); setLeaving(false); after?.(); }, 220);
  };
  const dismiss = () => {
    try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch { /* ignore */ }
    close();
  };
  const go = (e: React.MouseEvent) => {
    e.preventDefault();
    close(() =>
      user
        ? navigate({ to: LIST_URL } as never)
        : navigate({ to: "/login", search: { tab: "signup", redirect: LIST_URL, intent: "provider" } as never }),
    );
  };

  if (!open) return null;
  const imgs = previewImages.filter(Boolean).slice(0, 2) as string[];
  const guest = !user;

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center md:items-center md:p-6">
      <div
        aria-hidden
        onClick={dismiss}
        className={`absolute inset-0 bg-[rgba(11,31,58,0.42)] backdrop-blur-[2px] ${leaving ? "tg-fade-out" : "tg-fade-in"}`}
      />
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="psp-title"
        className={`relative max-h-[92dvh] w-full overflow-y-auto rounded-t-[28px] bg-white px-5 pb-[max(28px,env(safe-area-inset-bottom))] pt-2 shadow-[0_-12px_40px_rgba(11,31,58,0.18)] outline-none md:max-w-[420px] md:rounded-[28px] md:pb-7 ${leaving ? "tg-sheet-down" : "tg-sheet-up"}`}
      >
        <div className="mx-auto h-[5px] w-[38px] rounded-full bg-[rgba(60,60,67,0.22)] md:hidden" />
        <button
          type="button"
          onClick={dismiss}
          aria-label="Close"
          className="absolute right-3.5 top-3.5 grid h-8 w-8 place-items-center rounded-full bg-[rgba(118,118,128,0.12)] text-muted-foreground"
        >
          <X className="h-4 w-4" strokeWidth={2.4} />
        </button>

        {/* What their listing will look like */}
        <div aria-hidden className="relative mb-1 mt-[18px] flex h-[168px] items-center justify-center">
          <div className="absolute h-[150px] w-[220px] rounded-full bg-[radial-gradient(closest-side,#FFE4D2,rgba(255,228,210,0))]" />
          {[0, 1].map((i) => (
            <div
              key={i}
              className="absolute left-1/2 top-[22px] w-[136px] overflow-hidden rounded-2xl bg-white opacity-75 shadow-[0_8px_22px_rgba(11,31,58,0.12)]"
              style={{ transform: i === 0 ? "translateX(-118px) rotate(-7deg)" : "translateX(-18px) rotate(7deg)" }}
            >
              {imgs[i] ? <img src={imgs[i]} alt="" className="block h-[78px] w-full object-cover" /> : <div className="h-[78px] bg-[#EDEDF0]" />}
              <div className="px-2.5 pb-2.5 pt-2">
                <div className="h-2 w-4/5 rounded bg-[#E5E5EA]" />
                <div className="mt-1.5 h-2 w-1/2 rounded bg-[#FFD8C2]" />
              </div>
            </div>
          ))}
          <div className="relative w-[150px] overflow-hidden rounded-[18px] border-2 border-dashed border-[#F4A77A] bg-white shadow-[0_14px_34px_rgba(11,31,58,0.2)]">
            <div className="flex h-[84px] flex-col items-center justify-center gap-1 bg-[#FFF1E8] text-orange-ink">
              <Plus className="h-[26px] w-[26px]" />
              <span className="text-[11px] font-bold">Your photo</span>
            </div>
            <div className="px-[11px] pb-[11px] pt-[9px] text-left">
              <div className="text-[13px] font-bold text-navy">Your service here</div>
              <div className="mt-0.5 flex items-center gap-[3px] truncate text-[11px] text-muted-foreground">
                <MapPin className="h-[11px] w-[11px] shrink-0" />
                <span className="truncate">{locationLabel || "Your area"}</span>
              </div>
              <div className="mt-[3px] text-[12px] font-bold text-orange-ink">UGX —</div>
            </div>
          </div>
        </div>

        <h2 id="psp-title" className="mt-2.5 text-center text-[26px] font-bold leading-[1.15] tracking-[-0.02em] text-navy">
          Got a skill? Get paid
          <br />
          for it on Tuungane
        </h2>
        <p className="mx-2 mt-2 text-center text-[15px] leading-[1.45] text-muted-foreground">
          {guest
            ? "List what you do and reach customers near you. It’s free — create your account, then post in about 2 minutes."
            : "You haven’t posted a service yet. It’s free and takes about 2 minutes."}
        </p>

        <ul className="mx-1 mt-[22px] flex flex-col gap-3.5">
          {[
            { icon: <Search className="h-[18px] w-[18px]" />, t: "Show up when people search", s: "In search, Near you and your category" },
            { icon: <Phone className="h-[18px] w-[18px]" />, t: "Customers contact you directly", s: "By call, WhatsApp or message" },
            { icon: <Gift className="h-[18px] w-[18px]" />, t: "Free to list", s: "Boost it later if you want more views" },
          ].map((r) => (
            <li key={r.t} className="flex items-start gap-3">
              <span className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[10px] bg-[#FFF1E8] text-orange-ink">{r.icon}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold text-foreground">{r.t}</span>
                <span className="mt-px block text-[13px] leading-[1.35] text-muted-foreground">{r.s}</span>
              </span>
            </li>
          ))}
        </ul>

        <a
          href={guest ? `/login?tab=signup&intent=provider&redirect=${encodeURIComponent(LIST_URL)}` : LIST_URL}
          onClick={go}
          className={`flex h-[52px] w-full items-center justify-center gap-2 rounded-[14px] bg-orange-ink text-[17px] font-semibold text-white shadow-[0_8px_20px_rgba(194,65,12,0.28)] transition-transform active:scale-[0.98] ${guest ? "mt-6" : "mt-[26px]"}`}
        >
          <Plus className="h-5 w-5" strokeWidth={2.4} />
          Post a service
        </a>

        {guest ? (
          <>
            <div className="mt-2.5 flex items-center justify-center gap-1.5 text-[12px] font-semibold text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <span className="grid h-4 w-4 place-items-center rounded-full bg-orange-ink text-[10px] text-white">1</span>
                Create free account
              </span>
              <ChevronRight className="h-3 w-3 text-[#A1A1AA]" />
              <span className="inline-flex items-center gap-1">
                <span className="grid h-4 w-4 place-items-center rounded-full bg-[rgba(118,118,128,0.16)] text-[10px]">2</span>
                Post your service
              </span>
            </div>
            <div className="mt-1 flex h-11 items-center justify-center text-[15px] text-muted-foreground">
              Already on Tuungane?&nbsp;
              <Link
                to="/login"
                search={{ tab: "login", redirect: LIST_URL } as never}
                onClick={() => close()}
                className="font-semibold text-orange-ink"
              >
                Log in
              </Link>
            </div>
          </>
        ) : (
          <button type="button" onClick={dismiss} className="mt-1.5 flex h-11 w-full items-center justify-center text-[16px] font-semibold text-muted-foreground">
            Not now
          </button>
        )}
      </div>
    </div>
  );
}
