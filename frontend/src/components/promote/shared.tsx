import { useEffect, useRef, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Clock, Copy, Link2, MapPin, Megaphone, MessageCircle, ShoppingCart, X } from "lucide-react";
import { toast } from "sonner";
import { apiClient } from "@/lib/api";
import { useAuth } from "@/hooks/use-auth";
import { copyText, creditsUgx, fmtCr, rewardText, fmtDay, linkLabel, linkUrl, peKeys, suggestedMessage, whatsappHref, type PeCampaign, type PeSummary } from "@/lib/promote";

export function useSummary() {
  const { user } = useAuth();
  return useQuery({
    queryKey: peKeys.summary(user?.id),
    queryFn: async () => (await apiClient<{ data: PeSummary }>("/promote/summary")).data,
    enabled: !!user,
  });
}

export function WhatsAppIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden>
      <path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.1-1.2l-.4-.3z" />
    </svg>
  );
}
export function FacebookIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden>
      <path fill="currentColor" d="M13.5 21v-7.5h2.5l.4-3h-2.9V8.6c0-.9.3-1.5 1.5-1.5h1.5V4.4a20 20 0 0 0-2.2-.1c-2.2 0-3.7 1.3-3.7 3.8v2.4H8v3h2.6V21z" />
    </svg>
  );
}

/** Navy card with earned credits; the whole card opens the wallet. */
export function WalletCard() {
  const { data: s, isLoading } = useSummary();
  const stat = (icon: ReactNode, label: string, value: ReactNode) => (
    <div className="rounded-xl bg-white/10 p-2.5">
      <div className="flex items-center gap-1 text-[11px] text-white/70">{icon}{label}</div>
      <div className="mt-0.5 text-[17px] font-bold">{value}</div>
    </div>
  );
  return (
    <Link to="/promote/wallet" aria-label="Open wallet" className="mx-4 mt-4 block rounded-[20px] bg-navy p-4 text-white transition-transform active:scale-[0.99] md:mx-0">
      <div className="flex items-start justify-between">
        <div>
          <div className="text-[12px] font-semibold text-white/70">Ready to withdraw</div>
          <div className="mt-0.5 flex items-baseline gap-1.5">
            <span className="text-[32px] font-bold tracking-[-0.02em]">{isLoading ? "–" : fmtCr(s?.available)}</span>
            <span className="text-[16px] font-semibold">credits</span>
          </div>
          <div className="text-[13px] text-white/70">= {creditsUgx(s?.available ?? 0)}</div>
        </div>
        <span className="flex h-9 items-center rounded-full bg-white px-4 text-[14px] font-semibold text-navy">Withdraw</span>
      </div>
      <div className="mt-3.5 grid grid-cols-3 gap-2">
        {stat(<Clock className="h-3 w-3" />, "Pending", `${fmtCr(s?.pending)} cr`)}
        {stat(<MessageCircle className="h-3 w-3" />, "Enquiries", s?.enquiries ?? 0)}
        {stat(<Megaphone className="h-3 w-3" />, "Active", s?.active_campaigns ?? 0)}
      </div>
      <div className="mt-3 flex items-center justify-center gap-0.5 text-[13px] font-semibold text-white/85">
        Open wallet <ChevronRight className="h-3.5 w-3.5" />
      </div>
    </Link>
  );
}

export function PromoteTabs({ active }: { active: "campaigns" | "mine" }) {
  const cls = (on: boolean) =>
    `flex h-9 items-center whitespace-nowrap rounded-full px-3.5 text-[14px] font-semibold ${on ? "bg-navy text-white" : "bg-white text-foreground shadow-[0_0_0_0.5px_rgba(60,60,67,0.18)]"}`;
  return (
    <div role="tablist" aria-label="Promote & Earn sections" className="flex gap-2 px-4 pt-[18px] md:px-0">
      <Link to="/promote" search={{ tab: undefined } as never} role="tab" aria-selected={active === "campaigns"} className={cls(active === "campaigns")}>Campaigns</Link>
      <Link to="/promote" search={{ tab: "mine" } as never} role="tab" aria-selected={active === "mine"} className={cls(active === "mine")}>My campaigns</Link>
    </div>
  );
}

export function BudgetBar({ left, pool, endsAt, className = "" }: { left: number; pool: number; endsAt: string | null; className?: string }) {
  const pct = pool ? Math.round((left / pool) * 100) : 0;
  return (
    <div className={className}>
      <div className="h-1.5 overflow-hidden rounded-full bg-[#EEF0F3]"><div className="h-full rounded-full bg-[#15803D]" style={{ width: `${pct}%` }} /></div>
      <div className="mt-1 text-[12px] text-muted-foreground">{pct < 35 ? "Only " : ""}{fmtCr(left)} of {fmtCr(pool)} credits left · ends {fmtDay(endsAt)}</div>
    </div>
  );
}

export function Cover({ src, className }: { src: string | null; className: string }) {
  return src ? <img src={src} alt="" loading="lazy" className={`${className} object-cover`} /> : <div className={`${className} grid place-items-center bg-[#EDEDF0] text-muted-foreground`}><Megaphone className="h-5 w-5" /></div>;
}

export function LinkPill({ code, campaign }: { code: string; campaign: Pick<PeCampaign, "title" | "provider" | "area"> }) {
  const url = linkUrl(code);
  return (
    <div className="mt-3 flex items-center gap-2 rounded-xl bg-[#EAF6EE] py-2 pl-3 pr-2">
      <Link2 className="h-4 w-4 shrink-0 text-[#166534]" />
      <span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-[#166534]">{linkLabel(code)}</span>
      <button type="button" aria-label="Copy link" onClick={async () => { if (await copyText(url)) toast.success("Link copied"); else toast.error("Couldn’t copy the link"); }}
        className="grid h-[34px] w-[34px] place-items-center rounded-[10px] bg-white text-[#166534]"><Copy className="h-4 w-4" /></button>
      <a href={whatsappHref(suggestedMessage(campaign, url))} target="_blank" rel="noreferrer" aria-label="Share on WhatsApp"
        className="grid h-[34px] w-[34px] place-items-center rounded-[10px] bg-white text-[#128C4B]"><WhatsAppIcon className="h-[18px] w-[18px]" /></a>
    </div>
  );
}

export function CampaignCard({ c }: { c: PeCampaign }) {
  return (
    <div className="tg-card p-3">
      <Link to="/promote/c/$id" params={{ id: c.id }} className="block">
        <div className="flex gap-3">
          <Cover src={c.cover_url} className="h-[72px] w-[72px] shrink-0 rounded-xl" />
          <div className="min-w-0 flex-1">
            <div className="text-[16px] font-semibold leading-tight tracking-[-0.01em]">{c.title}</div>
            <div className="text-[13px] text-muted-foreground">{c.provider.name}</div>
            {c.area ? <div className="mt-px flex items-center gap-[3px] text-[13px] text-muted-foreground"><MapPin className="h-3 w-3" />{c.area}</div> : null}
            {c.bonus_per_customer > 0 ? (
              <span className="mt-1.5 inline-flex items-center gap-1 rounded-xl bg-[#EAF6EE] px-2.5 py-1 text-[12px] font-bold text-[#166534]"><ShoppingCart className="h-3 w-3" />+{c.bonus_per_customer} credits per customer</span>
            ) : null}
          </div>
          <div className="shrink-0 text-right">
            {rewardText(c.reward_per_enquiry).whole ? (
              <>
                <div className="text-[20px] font-bold leading-none text-orange-ink">{fmtCr(c.reward_per_enquiry)}</div>
                <div className="mt-0.5 text-[11px] leading-tight text-muted-foreground">credit{c.reward_per_enquiry === 1 ? "" : "s"} per<br />enquiry</div>
              </>
            ) : (
              <>
                <div className="text-[17px] font-bold leading-none text-orange-ink">{rewardText(c.reward_per_enquiry).big}</div>
                <div className="mt-0.5 text-[11px] leading-tight text-muted-foreground">per<br />enquiry</div>
              </>
            )}
          </div>
        </div>
        <BudgetBar left={c.credits_left} pool={c.pool_credits} endsAt={c.ends_at} className="mt-2.5" />
      </Link>
      {c.my_link ? (
        <LinkPill code={c.my_link.code} campaign={c} />
      ) : (
        <div className="mt-3 flex justify-end">
          <Link to="/promote/c/$id" params={{ id: c.id }} search={{ join: 1 } as never} className="tg-btn h-[38px] rounded-full px-4 text-[14px]">Join campaign</Link>
        </div>
      )}
    </div>
  );
}

/** Bottom sheet on phones, centred card on desktop. */
export function Sheet({ open, onClose, labelledBy, children }: { open: boolean; onClose: () => void; labelledBy: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    ref.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", onKey); };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center md:items-center md:p-6">
      <div aria-hidden onClick={onClose} className="tg-fade-in absolute inset-0 bg-[rgba(11,31,58,0.42)] backdrop-blur-[2px]" />
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={labelledBy}
        className="tg-sheet-up relative max-h-[92dvh] w-full overflow-y-auto rounded-t-[28px] bg-white px-5 pb-[max(28px,env(safe-area-inset-bottom))] pt-2 outline-none shadow-[0_-12px_40px_rgba(11,31,58,0.18)] md:max-w-[440px] md:rounded-[28px] md:pb-7">
        <div className="mx-auto h-[5px] w-[38px] rounded-full bg-[rgba(60,60,67,0.22)] md:hidden" />
        <button type="button" onClick={onClose} aria-label="Close" className="absolute right-3.5 top-3.5 grid h-8 w-8 place-items-center rounded-full bg-[rgba(118,118,128,0.12)] text-muted-foreground">
          <X className="h-4 w-4" strokeWidth={2.4} />
        </button>
        {children}
      </div>
    </div>
  );
}

export function Initials({ name, src, size = 38 }: { name: string; src?: string | null; size?: number }) {
  const palette = ["#7C3AED", "#0E7490", "#B45309", "#BE123C", "#15803D", "#C2410C", "#1D4ED8"];
  const ini = name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join("").toUpperCase() || "?";
  const color = palette[Math.abs([...name].reduce((h, ch) => h * 31 + ch.charCodeAt(0), 7)) % palette.length];
  return src ? (
    <img src={src} alt="" className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />
  ) : (
    <span className="grid shrink-0 place-items-center rounded-full text-[13px] font-bold text-white" style={{ width: size, height: size, background: color }}>{ini}</span>
  );
}
