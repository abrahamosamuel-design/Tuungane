import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Check, ChevronRight, Clock, Eye, Flag, Info, Loader2, MessageCircle, Pause, Phone, Play, ShoppingCart, Users } from "lucide-react";
import { toast } from "sonner";
import { apiClient } from "@/lib/api";
import { BackBar, EmptyCard, SkeletonBlock } from "@/components/tg";
import { Initials, Sheet, WhatsAppIcon } from "@/components/promote/shared";
import { ago, campaignStatus, fmtCr, fmtDay, hoursLeft, peKeys, ugx, type PeEnquiry, type PeProviderDetail } from "@/lib/promote";

export const Route = createFileRoute("/_authenticated/promote/manage/$id")({
  staticData: { hideHeaderOnMobile: true, hideBottomNavOnMobile: true },
  head: () => ({ meta: [{ title: "Campaign results — Tuungane" }] }),
  component: ManageCampaign,
});

const methodLabel = (m: string | null) =>
  m === "call" ? <><Phone className="h-3 w-3" />Tapped Call</> : m === "whatsapp" ? <><WhatsAppIcon className="h-3 w-3" />Tapped WhatsApp</> : <><MessageCircle className="h-3 w-3" />Messaged you</>;

function ManageCampaign() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const [tab, setTab] = useState<"check" | "approved" | "customers">("check");
  const [confirming, setConfirming] = useState<PeEnquiry | null>(null);
  const [reporting, setReporting] = useState<PeEnquiry | null>(null);
  const [busy, setBusy] = useState(false);

  const { data: c, isLoading } = useQuery({
    queryKey: peKeys.providerCampaign(id),
    queryFn: async () => (await apiClient<{ data: PeProviderDetail }>(`/promote/provider/campaigns/${id}`)).data,
  });
  const refresh = () => { qc.invalidateQueries({ queryKey: peKeys.providerCampaign(id) }); qc.invalidateQueries({ queryKey: ["pe-provider"] }); };

  const act = async (action: "pause" | "resume" | "end" | "cancel") => {
    if (action === "end" && !window.confirm("End this campaign now? Unused reward money comes back to you as credits.")) return;
    if (action === "cancel" && !window.confirm("Cancel this campaign before paying?")) return;
    setBusy(true);
    try {
      await apiClient.patch(`/promote/provider/campaigns/${id}`, { action });
      refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn’t update the campaign");
    } finally {
      setBusy(false);
    }
  };

  if (isLoading) return <div className="mx-auto max-w-2xl p-4"><SkeletonBlock className="h-[300px]" /></div>;
  if (!c) return <div className="mx-auto max-w-2xl p-4"><EmptyCard title="Campaign not found" action={<Link to="/promote/manage" className="tg-btn h-10 px-4 text-[15px]">Your campaigns</Link>} /></div>;

  const p = campaignStatus(c);
  const toCheck = c.enquiries.filter((e) => e.status !== "approved");
  const approved = c.enquiries.filter((e) => e.status === "approved" && !e.customer_bonus);
  const customers = c.enquiries.filter((e) => e.customer_bonus);
  const list = tab === "check" ? toCheck : tab === "approved" ? approved : customers;
  const used = c.committed;
  const pct = c.pool_credits ? Math.min(100, Math.round((used / c.pool_credits) * 100)) : 0;
  const seg = (on: boolean) => `h-10 flex-1 rounded-[10px] text-[14px] font-semibold ${on ? "bg-white shadow-[0_1px_3px_rgba(0,0,0,0.12)]" : ""}`;

  return (
    <div className="min-h-screen bg-background pb-10">
      <div className="mx-auto max-w-2xl">
        <BackBar to="/promote/manage" label="Campaigns" right={
          c.status === "active" ? <button type="button" disabled={busy} onClick={() => act("pause")} className="flex h-9 items-center gap-1 rounded-full bg-white px-3.5 text-[14px] font-semibold text-navy shadow-[0_0_0_0.5px_rgba(60,60,67,0.2)]"><Pause className="h-3.5 w-3.5" />Pause</button>
            : c.status === "paused" ? <button type="button" disabled={busy} onClick={() => act("resume")} className="flex h-9 items-center gap-1 rounded-full bg-white px-3.5 text-[14px] font-semibold text-navy shadow-[0_0_0_0.5px_rgba(60,60,67,0.2)]"><Play className="h-3.5 w-3.5" />Resume</button> : undefined
        } />
        <div className="px-4 pt-0.5">
          <div className="flex items-center gap-2">
            <span className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-[12px] font-bold ${p.cls}`}>{c.status === "active" ? <span className="h-[7px] w-[7px] rounded-full bg-[#15803D]" /> : null}{p.t}</span>
            {c.ends_at ? <span className="text-[13px] text-muted-foreground">{c.status === "ended" ? "Ended" : "Ends"} {fmtDay(c.ends_at)}</span> : null}
          </div>
          <h1 className="mt-1.5 text-[28px] font-bold leading-tight tracking-[-0.02em] text-navy">{c.title}</h1>
        </div>

        {c.status === "pending_payment" ? (
          <div className="tg-card mx-4 mt-3.5 p-4">
            <div className="text-[17px] font-bold text-navy">Pay {ugx(c.budget_ugx)} to go live</div>
            <p className="mt-1.5 text-[14px] leading-relaxed text-muted-foreground">Our team will contact you to confirm your Mobile Money payment. Quote this reference:</p>
            <div className="mt-2.5 rounded-xl bg-[#F2F2F7] py-3 text-center text-[22px] font-bold tracking-[0.08em] text-navy">{c.payment_reference}</div>
            <div className="mt-3 flex justify-between text-[14px]"><span className="text-muted-foreground">Promoter rewards</span><span className="font-semibold">{ugx(Math.round(c.pool_credits * 1000))}</span></div>
            <div className="mt-1 flex justify-between text-[14px]"><span className="text-muted-foreground">Tuungane fee</span><span className="font-semibold">{ugx(Math.round(c.fee_credits * 1000))}</span></div>
            <button type="button" disabled={busy} onClick={() => act("cancel")} className="mt-4 h-11 w-full rounded-xl text-[15px] font-semibold text-[#B91C1C]">Cancel campaign</button>
          </div>
        ) : (
          <>
            <div className="tg-card mx-4 mt-3.5 p-3.5">
              <div className="flex justify-between text-[14px] font-semibold"><span>Reward budget used</span><span>{fmtCr(used)} of {fmtCr(c.pool_credits)} credits</span></div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#EEF0F3]"><div className="h-full rounded-full bg-[#15803D]" style={{ width: `${pct}%` }} /></div>
              <div className="mt-3.5 grid grid-cols-3 gap-2">
                {[[<Users key="u" className="h-3 w-3" />, "Promoters", c.stats.promoters], [<Eye key="e" className="h-3 w-3" />, "Link visits", c.stats.visits], [<MessageCircle key="m" className="h-3 w-3" />, "Enquiries", c.stats.enquiries]].map(([i, l, v]) => (
                  <div key={l as string} className="rounded-xl bg-[#F7F7FA] p-2.5"><div className="flex items-center gap-1 text-[11px] text-muted-foreground">{i}{l}</div><div className="text-[18px] font-bold text-navy">{v as number}</div></div>
                ))}
              </div>
              <div className="mt-2.5 flex items-center justify-between">
                <span className="text-[13px] text-muted-foreground">{c.stats.enquiries} enquiries · {c.stats.customers} customers</span>
                <Link to="/promote/manage/$id/report" params={{ id: c.id }} className="flex items-center text-[14px] font-semibold text-orange-ink">Full report<ChevronRight className="h-3.5 w-3.5" /></Link>
              </div>
            </div>
            {c.status === "ended" && c.refunded_credits > 0 ? (
              <div className="mx-4 mt-3 flex gap-2.5 rounded-[14px] bg-[#EAF6EE] px-3.5 py-3 text-[13px] text-[#166534]"><Check className="h-4 w-4 shrink-0" />{fmtCr(c.refunded_credits)} unused credits were returned to your credit balance.</div>
            ) : null}

            <div className="mx-4 mt-[18px] flex gap-1.5 rounded-xl bg-[rgba(118,118,128,0.12)] p-[3px]">
              <button type="button" className={seg(tab === "check")} onClick={() => setTab("check")}>To check · {toCheck.length}</button>
              <button type="button" className={seg(tab === "approved")} onClick={() => setTab("approved")}>Approved · {approved.length}</button>
              {c.bonus_per_customer > 0 ? <button type="button" className={seg(tab === "customers")} onClick={() => setTab("customers")}>Customers · {customers.length}</button> : null}
            </div>
            {list.length ? (
              <div className="tg-card mx-4 mt-3 overflow-hidden">
                {list.map((e, i) => (
                  <div key={e.id}>
                    {i ? <div className="ml-[62px] h-[0.5px] bg-[rgba(60,60,67,0.16)]" /> : null}
                    <div className="px-3.5 py-3">
                      <div className="flex items-center gap-2.5">
                        <Initials name={e.customer.name} src={e.customer.avatar_url} />
                        <span className="min-w-0 flex-1">
                          <span className="block text-[15px] font-semibold">{e.customer.name}</span>
                          <span className="flex items-center gap-1 text-[13px] text-muted-foreground">{methodLabel(e.method)} · via {e.promoter.name}</span>
                        </span>
                        <span className="text-[13px] text-muted-foreground">{ago(e.created_at)}</span>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 [&>*]:whitespace-nowrap">
                        {e.customer_bonus ? (
                          <span className="inline-flex items-center gap-1 rounded-xl bg-[#EAF6EE] px-2.5 py-1 text-[12px] font-bold text-[#166534]"><ShoppingCart className="h-3 w-3" />Customer · {e.customer_bonus.credits} credit bonus paid</span>
                        ) : e.status === "flagged" ? (
                          <span className="inline-flex items-center gap-1 rounded-xl bg-[#EEF2F8] px-2.5 py-1 text-[12px] font-bold text-navy"><Info className="h-3 w-3" />Being checked by Tuungane</span>
                        ) : e.status === "pending" ? (
                          <span className="inline-flex items-center gap-1 rounded-xl bg-[#FFF7E6] px-2.5 py-1 text-[12px] font-bold text-[#92400E]"><Clock className="h-3 w-3" />Approves in {hoursLeft(e.approve_after)} h</span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-xl bg-[#EAF6EE] px-2.5 py-1 text-[12px] font-bold text-[#166534]"><Check className="h-3 w-3" strokeWidth={2.6} />Approved</span>
                        )}
                        <span className="flex gap-1.5">
                          {e.status === "pending" && !e.customer_bonus ? (
                            <button type="button" onClick={() => setReporting(e)} className="flex h-8 items-center gap-1 rounded-full bg-[#FDECEC] px-3 text-[13px] font-semibold text-[#B91C1C]"><Flag className="h-3.5 w-3.5" />Report</button>
                          ) : null}
                          {c.bonus_per_customer > 0 && !e.customer_bonus && e.status !== "flagged" && ["active", "paused"].includes(c.status) ? (
                            <button type="button" onClick={() => setConfirming(e)} className="flex h-8 items-center gap-1 rounded-full bg-[#15803D] px-3 text-[13px] font-semibold text-white"><ShoppingCart className="h-3.5 w-3.5" />Became a customer</button>
                          ) : null}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="mx-4 mt-3"><EmptyCard title={tab === "check" ? "Nothing to check" : tab === "approved" ? "No approved enquiries yet" : "No confirmed customers yet"} sub={tab === "check" ? "New enquiries from promoters appear here." : undefined} /></div>
            )}
            <p className="mx-5 mt-3 text-[13px] leading-relaxed text-muted-foreground">Not sure about one? Report it within 72 hours and Tuungane checks it before any credit is paid.</p>
            {["active", "paused"].includes(c.status) ? (
              <button type="button" disabled={busy} onClick={() => act("end")} className="mx-4 mt-3 h-11 w-[calc(100%-32px)] rounded-xl text-[15px] font-semibold text-[#B91C1C]">End campaign early</button>
            ) : null}
          </>
        )}
      </div>

      <ConfirmCustomerSheet e={confirming} bonus={c.bonus_per_customer} onClose={() => setConfirming(null)} onDone={() => { setConfirming(null); refresh(); setTab("customers"); }} />
      <ReportSheet e={reporting} onClose={() => setReporting(null)} onDone={() => { setReporting(null); refresh(); }} />
    </div>
  );
}

function ConfirmCustomerSheet({ e, bonus, onClose, onDone }: { e: PeEnquiry | null; bonus: number; onClose: () => void; onDone: () => void }) {
  const [type, setType] = useState<"booked" | "paid" | "other">("booked");
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  if (!e) return null;
  const first = e.customer.name.split(" ")[0];
  const save = async () => {
    setBusy(true);
    try {
      await apiClient.post(`/promote/provider/rewards/${e.id}/confirm`, { sale_type: type, amount_ugx: amount ? Number(amount) : null });
      toast.success(`${e.promoter.name} gets the ${bonus}-credit customer bonus`);
      onDone();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn’t confirm");
    } finally {
      setBusy(false);
    }
  };
  const opt = (v: typeof type, label: string) => (
    <button type="button" onClick={() => setType(v)} className={`h-12 flex-1 rounded-xl text-[15px] font-bold ${type === v ? "bg-[#FFF1E8] text-[#9A3412] shadow-[0_0_0_1.5px_#E8590C]" : "bg-white text-navy shadow-[0_0_0_0.5px_rgba(60,60,67,0.2)]"}`}>{label}</button>
  );
  return (
    <Sheet open onClose={onClose} labelledBy="pe-cc-title">
      <div className="mt-[18px] flex items-center gap-3">
        <Initials name={e.customer.name} src={e.customer.avatar_url} size={48} />
        <span><span className="block text-[17px] font-semibold">{e.customer.name}</span><span className="block text-[13px] text-muted-foreground">Contacted you {ago(e.created_at).toLowerCase()} · sent by {e.promoter.name}</span></span>
      </div>
      <h2 id="pe-cc-title" className="mt-[18px] text-[24px] font-bold tracking-[-0.02em] text-navy">Did {first} become a customer?</h2>
      <p className="mt-1.5 text-[15px] leading-snug text-muted-foreground">Confirming pays {e.promoter.name} the {bonus}-credit customer bonus from your campaign budget.</p>
      <div className="mt-[18px] text-[13px] font-semibold text-muted-foreground">WHAT DID THEY BUY?</div>
      <div className="mt-1.5 flex gap-2">{opt("booked", "Booked")}{opt("paid", "Paid in full")}{opt("other", "Other")}</div>
      <label htmlFor="pe-cc-amt" className="mt-4 block text-[13px] font-semibold text-muted-foreground">AMOUNT (OPTIONAL)</label>
      <div className="mt-1.5 flex h-12 items-center rounded-xl bg-[#F2F2F7] px-3.5 text-[17px]">
        <span className="mr-1.5 text-muted-foreground">UGX</span>
        <input id="pe-cc-amt" inputMode="numeric" value={amount ? Number(amount).toLocaleString() : ""} onChange={(ev) => setAmount(ev.target.value.replace(/\D/g, ""))} className="min-w-0 flex-1 bg-transparent outline-none" />
      </div>
      <button type="button" disabled={busy} onClick={save} className="mt-5 flex h-[52px] w-full items-center justify-center gap-2 rounded-[14px] bg-[#15803D] text-[17px] font-semibold text-white disabled:opacity-60">
        {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Check className="h-5 w-5" strokeWidth={2.6} />}Yes, confirm customer
      </button>
      <button type="button" onClick={onClose} className="mt-1 flex h-11 w-full items-center justify-center text-[16px] font-semibold text-muted-foreground">No, they didn’t buy</button>
    </Sheet>
  );
}

function ReportSheet({ e, onClose, onDone }: { e: PeEnquiry | null; onClose: () => void; onDone: () => void }) {
  const [why, setWhy] = useState("never_replied");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  if (!e) return null;
  const reasons: [string, string][] = [["never_replied", "They never replied"], ["fake", "Looks fake or spam"], ["existing", "Already my customer"], ["other", "Something else"]];
  const send = async () => {
    setBusy(true);
    try {
      await apiClient.post(`/promote/provider/rewards/${e.id}/report`, { note: `${reasons.find((r) => r[0] === why)?.[1]}${note ? ` — ${note}` : ""}` });
      toast.success("Reported — Tuungane will check it before any credit is paid");
      onDone();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn’t report");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet open onClose={onClose} labelledBy="pe-rp-title">
      <h2 id="pe-rp-title" className="mt-5 text-[24px] font-bold tracking-[-0.02em] text-navy">Report this enquiry</h2>
      <p className="mt-1 text-[15px] text-muted-foreground">{e.customer.name} · sent by {e.promoter.name}</p>
      <div className="mt-4 flex flex-col gap-2">
        {reasons.map(([v, l]) => (
          <button key={v} type="button" onClick={() => setWhy(v)} className={`flex h-12 items-center gap-3 rounded-xl px-3.5 text-left text-[15px] ${why === v ? "bg-[#FFF8F3] shadow-[0_0_0_1.5px_#E8590C]" : "bg-[#F7F7FA]"}`}>
            <span className={`box-border h-5 w-5 rounded-full bg-white ${why === v ? "border-[6px] border-orange-ink" : "border-2 border-[rgba(60,60,67,0.3)]"}`} />{l}
          </button>
        ))}
      </div>
      <textarea value={note} onChange={(ev) => setNote(ev.target.value)} rows={2} placeholder="Anything else Tuungane should know (optional)" className="mt-3 w-full resize-none rounded-xl bg-[#F2F2F7] px-3.5 py-3 text-[15px] outline-none" />
      <button type="button" disabled={busy} onClick={send} className="tg-btn mt-4 h-[52px] w-full text-[17px] disabled:opacity-60">{busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Flag className="h-5 w-5" />}Send report</button>
    </Sheet>
  );
}
