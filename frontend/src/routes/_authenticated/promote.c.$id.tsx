import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { Check, ChevronLeft, CircleDollarSign, Copy, Link2, Loader2, MapPin, Megaphone, Share, ShoppingCart, X } from "lucide-react";
import { toast } from "sonner";
import { apiClient } from "@/lib/api";
import { useAuth } from "@/hooks/use-auth";
import { BottomBar, SkeletonBlock, EmptyCard } from "@/components/tg";
import { BudgetBar, Cover, FacebookIcon, Sheet, WhatsAppIcon } from "@/components/promote/shared";
import { copyText, facebookHref, fmtCr, fmtDay, rewardText, linkLabel, linkUrl, peKeys, suggestedMessage, whatsappHref, type PeCampaign } from "@/lib/promote";

export const Route = createFileRoute("/_authenticated/promote/c/$id")({
  validateSearch: (s: Record<string, unknown>): { join?: number } => (s.join ? { join: 1 } : {}),
  staticData: { hideHeaderOnMobile: true, hideBottomNavOnMobile: true },
  head: () => ({ meta: [{ title: "Campaign — Promote & Earn" }] }),
  component: CampaignPage,
});

function Rule({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <div className="flex items-start gap-2.5">
      <span className={`grid h-[26px] w-[26px] shrink-0 place-items-center rounded-lg ${ok ? "bg-[#EAF6EE] text-[#15803D]" : "bg-[#FDECEC] text-[#B91C1C]"}`}>
        {ok ? <Check className="h-[15px] w-[15px]" strokeWidth={2.6} /> : <X className="h-[15px] w-[15px]" strokeWidth={2.6} />}
      </span>
      <span className="pt-0.5 text-[15px] leading-snug">{children}</span>
    </div>
  );
}

function CampaignPage() {
  const { id } = Route.useParams();
  const { join } = Route.useSearch();
  const { user } = useAuth();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [joining, setJoining] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const how = id === "how";

  const { data: c, isLoading, isError } = useQuery({
    queryKey: peKeys.campaign(id),
    queryFn: async () => (await apiClient<{ data: PeCampaign }>(`/promote/campaigns/${id}`)).data,
    enabled: !!user && !how,
  });

  const doJoin = async () => {
    if (!c || joining) return;
    if (c.my_link) { setShareOpen(true); return; }
    setJoining(true);
    try {
      const { data: link } = await apiClient.post<{ data: { id: string; code: string; visits: number } }>(`/promote/campaigns/${c.id}/join`);
      qc.setQueryData(peKeys.campaign(id), { ...c, my_link: link });
      qc.invalidateQueries({ queryKey: ["pe-campaigns"] });
      qc.invalidateQueries({ queryKey: ["pe-mine"] });
      qc.invalidateQueries({ queryKey: ["pe-summary"] });
      setShareOpen(true);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn’t join this campaign");
    } finally {
      setJoining(false);
    }
  };

  // "Join campaign" on a card lands here with ?join=1
  useEffect(() => {
    if (join && c && c.status === "active") {
      navigate({ to: "/promote/c/$id", params: { id }, search: {} as never, replace: true });
      void doJoin();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [join, c?.id]);

  const rules = c?.rules ?? { approve_hours: 72, attribution_days: 30, min_withdraw_credits: 10, customer_bonuses: true };

  if (!how && isLoading) return <div className="mx-auto max-w-2xl p-4"><SkeletonBlock className="h-[230px]" /><SkeletonBlock className="mt-4 h-40" /></div>;
  if (!how && (isError || !c)) return <div className="mx-auto max-w-2xl p-4"><EmptyCard title="This campaign isn’t available" action={<Link to="/promote" className="tg-btn h-10 px-4 text-[15px]">See campaigns</Link>} /></div>;

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto max-w-2xl">
        {c ? (
          <div className="relative h-[230px] md:mt-4 md:overflow-hidden md:rounded-2xl">
            <Cover src={c.cover_url} className="h-full w-full" />
            <Link to="/promote" aria-label="Back" className="absolute left-3 top-3.5 grid h-[38px] w-[38px] place-items-center rounded-full bg-white/90 text-navy"><ChevronLeft className="h-[22px] w-[22px]" /></Link>
            <span className={`absolute bottom-3 left-3 inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-[12px] font-bold text-white ${c.status === "active" ? "bg-[rgba(21,128,61,0.95)]" : "bg-[rgba(11,31,58,0.9)]"}`}>
              <Megaphone className="h-3 w-3" />{c.status === "active" ? `Campaign · ends ${fmtDay(c.ends_at)}` : "Campaign ended"}
            </span>
          </div>
        ) : (
          <div className="flex h-[52px] items-center px-2 pt-2"><Link to="/promote" className="flex h-11 items-center px-2 text-[17px] text-orange-ink"><ChevronLeft className="h-6 w-6" />Promote &amp; Earn</Link></div>
        )}

        {c ? (
          <div className="px-4 pt-3.5">
            <h1 className="text-[26px] font-bold leading-tight tracking-[-0.02em] text-navy">{c.title}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-1 text-[14px] text-muted-foreground">{c.provider.name}{c.area ? <><span>·</span><MapPin className="h-3.5 w-3.5" />{c.area}</> : null}</div>
            {c.service_id ? <Link to="/service/$id" params={{ id: c.service_id }} className="mt-1.5 inline-block text-[15px] font-semibold text-orange-ink">View the service</Link> : null}
          </div>
        ) : (
          <div className="px-4 pt-0.5"><h1 className="tg-title">How it works</h1></div>
        )}

        {c ? (
          <>
            <div className="mx-4 mt-4 flex items-center gap-3.5 rounded-[18px] bg-[#FFF1E8] p-4">
              <span className="grid h-[52px] w-[52px] shrink-0 place-items-center rounded-2xl bg-orange-ink text-white"><CircleDollarSign className="h-7 w-7" /></span>
              <span>
                <span className="block text-[22px] font-bold tracking-[-0.01em] text-[#9A3412]">{rewardText(c.reward_per_enquiry).whole ? `${fmtCr(c.reward_per_enquiry)} credit${c.reward_per_enquiry === 1 ? "" : "s"} per enquiry` : `${rewardText(c.reward_per_enquiry).big} per enquiry`}</span>
                <span className="block text-[14px] text-[#9A3412]">{rewardText(c.reward_per_enquiry).whole ? `= ${rewardText(c.reward_per_enquiry).ugx}` : `= ${fmtCr(c.reward_per_enquiry)} credit`} for each person who gets in touch</span>
              </span>
            </div>
            {c.bonus_per_customer > 0 && rules.customer_bonuses ? (
              <div className="mx-4 mt-2 flex items-center gap-3.5 rounded-[18px] bg-[#EAF6EE] px-4 py-3.5">
                <span className="grid h-[52px] w-[52px] shrink-0 place-items-center rounded-2xl bg-[#15803D] text-white"><ShoppingCart className="h-[26px] w-[26px]" /></span>
                <span>
                  <span className="block text-[20px] font-bold text-[#166534]">+{c.bonus_per_customer} credits per customer</span>
                  <span className="block text-[14px] text-[#166534]">When someone you sent books or pays, and {c.provider.name} confirms it</span>
                </span>
              </div>
            ) : null}
            <div className="tg-card mx-4 mt-3 p-3.5">
              <div className="flex justify-between text-[14px]"><span className="font-semibold">Reward budget</span><span className="text-muted-foreground">{fmtCr(c.credits_left)} of {fmtCr(c.pool_credits)} credits left</span></div>
              <BudgetBar left={c.credits_left} pool={c.pool_credits} endsAt={c.ends_at} className="mt-2 [&>div:last-child]:hidden" />
              <div className="mt-1.5 text-[13px] text-muted-foreground">The campaign stops when the budget runs out or on {fmtDay(c.ends_at)}.</div>
            </div>
          </>
        ) : null}

        <div className="px-4 pb-2.5 pt-[22px]"><h2 className="tg-h2">What counts as an enquiry</h2></div>
        <div className="tg-card mx-4 flex flex-col gap-3 p-3.5">
          <Rule ok>Someone opens <b>your link</b>, signs in, then <b>messages, calls or taps WhatsApp</b> on this provider.</Rule>
          <Rule ok>They get in touch within <b>{rules.attribution_days} days</b> of opening your link.</Rule>
          <Rule ok={false}>Link opens on their own, you contacting yourself, or someone who already contacted this provider.</Rule>
          <Rule ok={false}>The same person more than once.</Rule>
        </div>

        {(!c || (c.bonus_per_customer > 0 && rules.customer_bonuses)) ? (
          <>
            <div className="px-4 pb-2.5 pt-[22px]"><h2 className="tg-h2">What counts as a customer</h2></div>
            <div className="tg-card mx-4 flex flex-col gap-3 p-3.5">
              <Rule ok>Someone whose enquiry came from your link <b>books or pays</b>.</Rule>
              <Rule ok>The provider confirms it on Tuungane. Campaigns that pay a customer bonus show it on the card.</Rule>
            </div>
          </>
        ) : null}

        <div className="px-4 pb-2.5 pt-[22px]"><h2 className="tg-h2">When you get paid</h2></div>
        <div className="tg-card mx-4 overflow-hidden divide-y-[0.5px] divide-[rgba(60,60,67,0.16)]">
          {[
            ["Pending", "bg-[#FFF7E6] text-[#92400E]", "Straight after the enquiry"],
            ["Approved", "bg-[#EAF6EE] text-[#166534]", `After ${rules.approve_hours} hours, unless the provider reports a problem`],
            ["Withdraw", "bg-[#EEF2F8] text-navy", `From ${rules.min_withdraw_credits} credits, to MTN or Airtel Money`],
          ].map(([t, cls, d]) => (
            <div key={t} className="flex items-center gap-3 px-3.5 py-3">
              <span className={`w-[78px] shrink-0 rounded-xl py-1 text-center text-[12px] font-bold ${cls}`}>{t}</span>
              <span className="flex-1 text-[14px]">{d}</span>
            </div>
          ))}
        </div>
        <p className="mx-5 mt-3.5 text-[13px] leading-relaxed text-muted-foreground">Share honestly. No spam, fake accounts or made-up claims — rewards from these are reversed and the account may be closed.</p>

        {c && c.status === "active" ? (
          <BottomBar>
            <button type="button" onClick={doJoin} disabled={joining} className="tg-btn h-[52px] w-full text-[17px] disabled:opacity-60">
              {joining ? <Loader2 className="h-5 w-5 animate-spin" /> : <Link2 className="h-5 w-5" />}
              {c.my_link ? "Share my link" : "Join & get my link"}
            </button>
          </BottomBar>
        ) : <div className="h-10" />}
      </div>

      {c && c.my_link ? <ShareSheet open={shareOpen} onClose={() => setShareOpen(false)} c={c} code={c.my_link.code} /> : null}
    </div>
  );
}

function ShareSheet({ open, onClose, c, code }: { open: boolean; onClose: () => void; c: PeCampaign; code: string }) {
  const url = linkUrl(code);
  const [msg, setMsg] = useState(() => suggestedMessage(c, url));
  const copy = async (text: string, label: string) => { if (await copyText(text)) toast.success(`${label} copied`); else toast.error("Couldn’t copy"); };
  const more = async () => {
    if (navigator.share) {
      try { await navigator.share({ text: msg }); } catch { /* cancelled */ }
    } else copy(msg, "Message");
  };
  const btn = (icon: ReactNode, label: string, cls: string, props: Record<string, unknown>) => {
    const El = (props.href ? "a" : "button") as "a";
    return (
      <El {...(props as object)} className="flex flex-col items-center gap-1.5 text-[12px] font-semibold text-foreground">
        <span className={`grid h-14 w-14 place-items-center rounded-[18px] ${cls}`}>{icon}</span>{label}
      </El>
    );
  };
  return (
    <Sheet open={open} onClose={onClose} labelledBy="pe-share-title">
      <div className="mt-[18px] flex justify-center"><span className="grid h-[60px] w-[60px] place-items-center rounded-full bg-[#EAF6EE] text-[#15803D]"><Check className="h-[30px] w-[30px]" strokeWidth={2.6} /></span></div>
      <h2 id="pe-share-title" className="mt-3 text-center text-[24px] font-bold tracking-[-0.02em] text-navy">You’re in! Share your link</h2>
      <p className="mx-2.5 mt-1.5 text-center text-[15px] leading-snug text-muted-foreground">You earn {rewardText(c.reward_per_enquiry).whole ? `${fmtCr(c.reward_per_enquiry)} credit${c.reward_per_enquiry === 1 ? "" : "s"}` : rewardText(c.reward_per_enquiry).big} each time someone you send gets in touch with {c.provider.name}.</p>
      <div className="mt-[18px] flex items-center gap-2 rounded-[14px] bg-[#F2F2F7] py-2 pl-3.5 pr-2">
        <Link2 className="h-[18px] w-[18px] shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{linkLabel(code)}</span>
        <button type="button" onClick={() => copy(url, "Link")} className="h-9 rounded-[10px] bg-navy px-3.5 text-[14px] font-semibold text-white">Copy</button>
      </div>
      <div className="mt-5 flex justify-around">
        {btn(<WhatsAppIcon className="h-7 w-7" />, "WhatsApp", "bg-[#E7F8EE] text-[#128C4B]", { href: whatsappHref(msg), target: "_blank", rel: "noreferrer" })}
        {btn(<FacebookIcon className="h-7 w-7" />, "Facebook", "bg-[#E8F0FE] text-[#1877F2]", { href: facebookHref(url), target: "_blank", rel: "noreferrer" })}
        {btn(<Copy className="h-6 w-6" />, "Copy text", "bg-[#F2F2F7] text-navy", { type: "button", onClick: () => copy(msg, "Message") })}
        {btn(<Share className="h-6 w-6" />, "More", "bg-[#F2F2F7] text-navy", { type: "button", onClick: more })}
      </div>
      <label htmlFor="pe-msg" className="mt-5 block text-[13px] font-semibold text-muted-foreground">SUGGESTED MESSAGE</label>
      <textarea id="pe-msg" value={msg} onChange={(e) => setMsg(e.target.value)} rows={4}
        className="mt-1.5 w-full resize-none rounded-[14px] bg-[#FFF8F3] px-3.5 py-3 text-[15px] leading-relaxed shadow-[inset_0_0_0_1px_rgba(194,65,12,0.18)] outline-none focus:shadow-[inset_0_0_0_1.5px_#E8590C]" />
      <div className="mt-1 text-[13px] text-muted-foreground">You can edit it before you share.</div>
      <Link to="/promote" search={{ tab: "mine" } as never} onClick={onClose} className="mt-[18px] flex h-12 items-center justify-center rounded-[14px] bg-[rgba(11,31,58,0.07)] text-[16px] font-semibold text-navy">See it in My campaigns</Link>
    </Sheet>
  );
}
