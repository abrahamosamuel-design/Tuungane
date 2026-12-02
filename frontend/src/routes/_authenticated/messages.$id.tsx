import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { apiClient } from "@/lib/api";
import { useAuth } from "@/hooks/use-auth";
import { ShieldCheck, Flag, Ban, Loader2, MapPin, CheckCircle2, Star, Download, ChevronLeft, ChevronRight, Check, CheckCheck, Clock, MoreHorizontal, ArrowUp, User as UserIcon } from "lucide-react";
import { Avatar } from "@/components/social/Avatar";
import { toast } from "sonner";
import { markConversationRead } from "@/lib/messaging";
import { AcceptJobDialog } from "@/components/pages/profile/AcceptJobDialog";
import { Dialog, DialogContent } from "@/components/ui/dialog";

export const Route = createFileRoute("/_authenticated/messages/$id")({
    staticData: {
      hideFooter: true,
      hideBottomNavOnMobile: true,
      hideHeaderOnMobile: true,
    },
  head: () => ({ meta: [{ title: "Conversation — Tuungane" }] }),
  component: ConversationPage,
});

type Conv = {
  id: string;
  service_request_id: string;
  customer_id: string;
  provider_id: string;
  status: string;
  provider_response_id: string | null;
  direct_booking_id?: string | null;
};

type Msg = {
  id: string;
  conversation_id: string;
  sender_id: string;
  receiver_id: string;
  body: string;
  created_at: string;
  is_read: boolean;
  _status?: 'sending' | 'error';
};

type Profile = { id: string; full_name: string; avatar_url: string | null };
type Req = { id: string; service_needed: string; title: string | null; description?: string | null; status: string; location: string | null; budget_range: string | null; selected_provider_id: string | null; urgent_flag: boolean | null; urgency: string | null; public_profile_id: string | null; quantity: number | null; price_total: number | null; attachment_url?: string | null; media_urls?: string[] | null; };
type ServiceProfile = { id: string; name: string };


function ConversationPage() {
  const { id } = Route.useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [conv, setConv] = useState<Conv | null>(null);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [other, setOther] = useState<Profile | null>(null);
  const [req, setReq] = useState<Req | null>(null);
  const [serviceProfile, setServiceProfile] = useState<ServiceProfile | null>(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [busy, setBusy] = useState(true);
  const [acceptJobOpen, setAcceptJobOpen] = useState(false);
  const [selectedImageIndex, setSelectedImageIndex] = useState<number | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const allImages = req ? [req.attachment_url, ...(req.media_urls || [])].filter(Boolean) as string[] : [];

  const handleDownload = async (url: string) => {
    try {
      const response = await fetch(url);
      const blob = await response.blob();
      const objectUrl = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = "tuungane-attachment.jpg";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(objectUrl);
    } catch (err) {
      console.error("Failed to download image", err);
      window.open(url, "_blank");
    }
  };

  useEffect(() => {
    if (!user) return;
    let active = true;

    const load = async () => {
      if (id === "mockup") {
        setConv({ id: "mockup", service_request_id: "req1", customer_id: user?.id ?? "c1", provider_id: "p1", status: "open", provider_response_id: null });
        setOther({ id: "p1", full_name: "Jane Doe", avatar_url: null });
        setReq({ id: "req1", service_needed: "Fix leaking pipe", title: "Emergency Kitchen Leak", status: "requested", location: "Nairobi", budget_range: "KES 2000 - 5000", selected_provider_id: null, urgent_flag: true, urgency: "urgent", public_profile_id: null });
        setServiceProfile({ id: "sp1", name: "Jane's Plumbing Services" });
        setMessages([
          { id: "m1", conversation_id: "mockup", sender_id: user?.id ?? "c1", receiver_id: "p1", body: "Hi Jane, I have an emergency leak in my kitchen. Can you help?", created_at: new Date(Date.now() - 3600000).toISOString(), is_read: true },
          { id: "m2", conversation_id: "mockup", sender_id: "p1", receiver_id: user?.id ?? "c1", body: "Hello! Yes, I can come over in about 30 minutes. Please turn off the main water valve.", created_at: new Date(Date.now() - 3500000).toISOString(), is_read: true },
          { id: "m3", conversation_id: "mockup", sender_id: user?.id ?? "c1", receiver_id: "p1", body: "Just turned it off. See you soon!", created_at: new Date(Date.now() - 3400000).toISOString(), is_read: true },
        ]);
        setBusy(false);
        return;
      }
      
      try {
        const response = await apiClient<{ data: { conv: Conv, other: Profile | null, req: Req | null, messages: Msg[], serviceProfile: ServiceProfile | null } }>(`/messages/${id}`);
        if (!active) return;
        
        const { conv: c, other: prof, req: r, messages: msgs, serviceProfile: sp } = response.data;
        
        setConv(c);
        setOther(prof);
        setReq(r);
        setMessages(msgs || []);
        setServiceProfile(sp);
        setBusy(false);
        void markConversationRead(id);
      } catch (err) {
        if (!active) return;
        console.error("Failed to fetch conversation", err);
        setBusy(false);
      }
    };

    load();

    const interval = setInterval(load, 5000); // Poll every 5s for new messages

    return () => { active = false; clearInterval(interval); };
  }, [id, user?.id]);

  const [menuOpen, setMenuOpen] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length]);

  // When the keyboard opens/closes, keep the latest message in view.
  useEffect(() => {
    const vv = typeof window !== "undefined" ? window.visualViewport : null;
    if (!vv) return;
    const onResize = () => endRef.current?.scrollIntoView({ block: "end" });
    vv.addEventListener("resize", onResize);
    return () => vv.removeEventListener("resize", onResize);
  }, []);

  const send = async () => {
    if (!user || !conv) return;
    const body = text.trim();
    if (!body) return;
    if (body.length > 4000) { toast.error("Message too long"); return; }
    
    const tempId = "temp-" + Date.now();
    const optimisticMsg: Msg = {
      id: tempId,
      conversation_id: conv.id,
      sender_id: user.id,
      receiver_id: conv.customer_id === user.id ? conv.provider_id : conv.customer_id,
      body,
      created_at: new Date().toISOString(),
      is_read: false,
      _status: 'sending'
    };
    
    setMessages((prev) => [...prev, optimisticMsg]);
    setText("");
    setSending(true);
    try {
      const response = await apiClient.post<{ data: Msg }>(`/messages/${conv.id}/messages`, { body });
      setMessages((prev) => prev.map(m => m.id === tempId ? response.data : m));
    } catch (err: any) {
      toast.error(err.response?.data?.error || "Failed to send message");
      setMessages((prev) => prev.filter(m => m.id !== tempId));
    } finally {
      setSending(false);
    }
  };

  const reportConversation = async () => {
    if (!conv) return;
    const reason = prompt("Briefly describe the issue (visible to moderators):");
    if (!reason) return;
    try {
      await apiClient.post(`/messages/${conv.id}/report`, { reason });
      toast.success("Reported. Moderators will review.");
    } catch (err: any) {
      toast.error(err.response?.data?.error || "Failed to report");
    }
  };

  const blockOther = async () => {
    if (!conv || !user) return;
    const otherId = conv.customer_id === user.id ? conv.provider_id : conv.customer_id;
    if (!confirm("Block this user? They won't be able to message you again.")) return;
    try {
      await apiClient.post(`/messages/block`, { id: otherId });
      toast.success("User blocked");
      navigate({ to: "/messages" });
    } catch (err: any) {
      toast.error(err.response?.data?.error || "Failed to block user");
    }
  };

  if (!user) return null;
  if (busy) return <><div className="mx-auto max-w-3xl px-4 py-10 text-sm text-muted-foreground">Loading…</div></>;
  if (!conv) return <><div className="mx-auto max-w-3xl px-4 py-10 text-sm text-muted-foreground">Conversation not found.</div></>;

  const dayLabel = (iso: string) => {
    const d = new Date(iso);
    const today = new Date();
    const y = new Date(); y.setDate(today.getDate() - 1);
    if (d.toDateString() === today.toDateString()) return "Today";
    if (d.toDateString() === y.toDateString()) return "Yesterday";
    return d.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short", year: d.getFullYear() === today.getFullYear() ? undefined : "numeric" });
  };
  const timeLabel = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const otherName = serviceProfile?.name ?? other?.full_name ?? "User";
  const bookingHref = conv.direct_booking_id ? "/direct-bookings/$id" : "/requests/$id";

  return (
    <>
      <section className="relative flex min-h-0 w-full flex-1 flex-col bg-background">

        {/* Header */}
        <div className="tg-glass sticky top-0 z-20 flex items-center gap-2 border-b-[0.5px] border-[rgba(60,60,67,0.18)] px-2 py-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
          <button onClick={() => navigate({ to: "/messages" })} aria-label="Back to messages"
            className="flex h-10 w-10 items-center justify-center rounded-full text-orange-ink hover:bg-black/5 lg:hidden">
            <ChevronLeft className="h-7 w-7" strokeWidth={2.2} />
          </button>
          <Link to="/u/$id" params={{ id: other?.id ?? "" }} className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl px-1 py-0.5 lg:px-2">
            <Avatar name={otherName} url={other?.avatar_url ?? null} size={40} />
            <div className="min-w-0">
              <p className="truncate text-[16px] font-semibold leading-tight text-navy">{otherName}</p>
              <p className="truncate text-[12px] text-muted-foreground">
                {serviceProfile && other?.full_name ? other.full_name
                  : req ? `Re: ${req.title ?? req.service_needed}`
                  : "Tap to view profile"}
              </p>
            </div>
          </Link>
          {conv.service_request_id && (
            <Link to="/requests/$id" params={{ id: conv.service_request_id }} className="tg-chip hidden h-8 items-center text-[13px] sm:inline-flex">Open request</Link>
          )}
          {conv.direct_booking_id && (
            <Link to="/direct-bookings/$id" params={{ id: conv.direct_booking_id }} className="tg-chip hidden h-8 items-center text-[13px] sm:inline-flex">Open booking</Link>
          )}
          <div className="relative">
            <button onClick={() => setMenuOpen((v) => !v)} aria-label="More options" aria-expanded={menuOpen}
              className="flex h-10 w-10 items-center justify-center rounded-full text-navy hover:bg-black/5">
              <MoreHorizontal className="h-5 w-5" />
            </button>
            {menuOpen && (
              <>
                <button aria-hidden tabIndex={-1} className="fixed inset-0 z-30 cursor-default" onClick={() => setMenuOpen(false)} />
                <div className="absolute right-0 top-11 z-40 w-52 overflow-hidden rounded-2xl bg-white py-1 shadow-[0_12px_40px_rgba(11,31,58,0.18),0_0_0_0.5px_rgba(60,60,67,0.18)]">
                  <Link to="/u/$id" params={{ id: other?.id ?? "" }} className="flex items-center gap-3 px-4 py-3 text-[15px] hover:bg-black/[0.03]">
                    <UserIcon className="h-[18px] w-[18px] text-navy" />View profile
                  </Link>
                  <button onClick={() => { setMenuOpen(false); void reportConversation(); }} className="flex w-full items-center gap-3 px-4 py-3 text-left text-[15px] hover:bg-black/[0.03]">
                    <Flag className="h-[18px] w-[18px] text-navy" />Report conversation
                  </button>
                  <button onClick={() => { setMenuOpen(false); void blockOther(); }} className="flex w-full items-center gap-3 px-4 py-3 text-left text-[15px] text-[#B42318] hover:bg-black/[0.03]">
                    <Ban className="h-[18px] w-[18px]" />Block user
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Thread */}
        <div className="scrollbar-none flex-1 overflow-y-auto px-3 pb-3 pt-3 sm:px-5">

        {req && (
          <div className="tg-card mx-auto mb-3 max-w-2xl p-3">
            <div className="flex items-start gap-3">
              {allImages.length > 0 ? (
                <button onClick={() => setSelectedImageIndex(0)} className="relative shrink-0">
                  <img src={allImages[0]} alt="" className="h-12 w-12 rounded-xl object-cover" />
                  {allImages.length > 1 && (
                    <span className="absolute -bottom-1 -right-1 rounded-full bg-navy px-1.5 text-[10px] font-bold text-white">+{allImages.length - 1}</span>
                  )}
                </button>
              ) : null}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded-full bg-[#EEF2F8] px-2 py-0.5 text-[11px] font-semibold capitalize text-navy">{req.status.replace("_", " ")}</span>
                  {(req.urgent_flag || req.urgency === "urgent" || req.urgency === "today") && (
                    <span className="rounded-full bg-[#FDECEC] px-2 py-0.5 text-[11px] font-semibold text-[#B42318]">Urgent</span>
                  )}
                </div>
                <p className="mt-1 line-clamp-1 text-[15px] font-semibold text-navy">{req.title || req.service_needed}</p>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12px] text-muted-foreground">
                  {req.quantity && <span>Qty {req.quantity}</span>}
                  {req.price_total && <span className="font-semibold text-navy">UGX {req.price_total.toLocaleString()}</span>}
                  {req.location && <span className="inline-flex items-center gap-0.5"><MapPin className="h-3 w-3" />{req.location}</span>}
                  {req.budget_range && <span>Budget {req.budget_range}</span>}
                </div>
              </div>
            </div>
            {(() => {
              let action: ReactNode = null;
              const cls = "tg-btn mt-3 h-10 w-full text-[15px]";
              if (conv.customer_id === user.id && req.status === "requested")
                action = <Link to={bookingHref} params={{ id: req.id }} className={cls}>{conv.direct_booking_id ? "View booking" : "Select provider"}</Link>;
              else if (conv.provider_id === user.id && req.status === "requested")
                action = <button onClick={() => setAcceptJobOpen(true)} className={`${cls} bg-green`}><CheckCircle2 className="h-4 w-4" />Accept job</button>;
              else if (conv.provider_id === user.id && req.status === "accepted")
                action = <Link to={bookingHref} params={{ id: req.id }} className={cls}>Start job</Link>;
              else if (req.status === "in_progress")
                action = <Link to={bookingHref} params={{ id: req.id }} className={cls}>Mark complete</Link>;
              else if (conv.customer_id === user.id && req.status === "completed")
                action = <Link to={bookingHref} params={{ id: req.id }} className={cls}><Star className="h-4 w-4" />Leave a review</Link>;
              return action;
            })()}
          </div>
        )}

        <div className="mx-auto mb-3 flex max-w-md items-center justify-center gap-1.5 px-4 text-center text-[12px] text-[#166534]">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
          <span>Keep payments and key details on Tuungane for your safety.</span>
        </div>

        <div className="mx-auto flex max-w-2xl flex-col">
            {messages.length === 0 && (
              <div className="mx-auto mt-10 flex max-w-xs flex-col items-center text-center">
                <Avatar name={otherName} url={other?.avatar_url ?? null} size={64} />
                <p className="mt-3 text-[16px] font-semibold text-navy">Say hello to {otherName}</p>
                <p className="mt-1 text-[13px] text-muted-foreground">Describe what you need, when, and where.</p>
              </div>
            )}
            {messages.map((m, i) => {
              const mine = m.sender_id === user.id;
              const prev = messages[i - 1];
              const next = messages[i + 1];
              const newDay = !prev || new Date(prev.created_at).toDateString() !== new Date(m.created_at).toDateString();
              const gap = (a?: Msg, b?: Msg) => !!a && !!b && a.sender_id === b.sender_id &&
                Math.abs(new Date(b.created_at).getTime() - new Date(a.created_at).getTime()) < 5 * 60 * 1000 &&
                new Date(a.created_at).toDateString() === new Date(b.created_at).toDateString();
              const groupedWithPrev = !newDay && gap(prev, m);
              const groupedWithNext = gap(m, next);
              const radius = mine
                ? `rounded-[20px] ${groupedWithPrev ? "rounded-tr-[6px]" : ""} ${groupedWithNext ? "rounded-br-[6px]" : "rounded-br-[6px]"}`
                : `rounded-[20px] ${groupedWithPrev ? "rounded-tl-[6px]" : ""} ${groupedWithNext ? "rounded-bl-[6px]" : "rounded-bl-[6px]"}`;
              return (
                <div key={m.id}>
                  {newDay && (
                    <div className="my-3 flex justify-center">
                      <span className="rounded-full bg-black/[0.05] px-3 py-1 text-[12px] font-medium text-muted-foreground">{dayLabel(m.created_at)}</span>
                    </div>
                  )}
                  <div className={`flex ${mine ? "justify-end" : "justify-start"} ${groupedWithPrev ? "mt-0.5" : "mt-2"}`}>
                    <div className={`max-w-[78%] px-3.5 py-2 text-[16px] leading-snug ${radius} ${
                      mine ? "bg-navy text-white" : "bg-white text-[#1C1C1E] shadow-[0_0_0_0.5px_rgba(60,60,67,0.12)]"
                    } ${m._status === "sending" ? "opacity-70" : ""}`}>
                      <p className="whitespace-pre-wrap break-words">{m.body}</p>
                    </div>
                  </div>
                  {!groupedWithNext && (
                    <div className={`mt-1 flex items-center gap-1 px-1 text-[11px] text-muted-foreground ${mine ? "justify-end" : "justify-start"}`}>
                      <span>{timeLabel(m.created_at)}</span>
                      {mine && (
                        m._status === "sending" ? <><Clock className="h-3 w-3" /><span>Sending</span></> :
                        m.is_read ? <><CheckCheck className="h-3.5 w-3.5 text-orange-ink" /><span>Read</span></> :
                        <><Check className="h-3.5 w-3.5" /><span>Sent</span></>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
            <div ref={endRef} />
          </div>
        </div>

        {/* Composer */}
        <div className="tg-glass shrink-0 border-t-[0.5px] border-[rgba(60,60,67,0.18)] px-3 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          <div className="mx-auto flex max-w-2xl items-end gap-2">
            <div className="flex min-h-[44px] flex-1 items-end rounded-[22px] bg-white px-4 shadow-[0_0_0_0.5px_rgba(60,60,67,0.25)] focus-within:shadow-[0_0_0_1.5px_var(--orange)]">
              <textarea
                ref={inputRef}
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  const el = e.target; el.style.height = "auto"; el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
                }}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && window.matchMedia("(min-width: 1024px)").matches) { e.preventDefault(); void send(); } }}
                rows={1}
                maxLength={4000}
                placeholder="Message"
                aria-label="Message"
                className="max-h-32 w-full resize-none bg-transparent py-[11px] text-[16px] leading-[22px] outline-none placeholder:text-muted-foreground"
              />
            </div>
            <button onClick={() => { void send(); if (inputRef.current) inputRef.current.style.height = "auto"; }}
              disabled={sending || !text.trim()} aria-label="Send"
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-all duration-150 ${
                text.trim() ? "scale-100 bg-orange-ink text-white shadow-[0_4px_12px_rgba(194,65,12,0.35)] active:scale-95" : "scale-95 bg-black/[0.08] text-muted-foreground"
              }`}>
              {sending ? <Loader2 className="h-5 w-5 animate-spin" /> : <ArrowUp className="h-5 w-5" strokeWidth={2.6} />}
            </button>
          </div>
        </div>
      </section>

      {req && acceptJobOpen && (
        <AcceptJobDialog
          open={acceptJobOpen}
          onOpenChange={setAcceptJobOpen}
          requestId={req.id}
          initialPrice={req.price_total || 0}
          onAccepted={() => setReq({ ...req, status: 'accepted' })}
          isDirectBooking={!!conv.direct_booking_id}
        />
      )}

      {/* Image viewer dialog */}
      <Dialog open={selectedImageIndex !== null} onOpenChange={(open) => !open && setSelectedImageIndex(null)}>
        <DialogContent className="max-w-3xl border-0 bg-transparent p-0 shadow-none [&>button]:text-white outline-none">
          {selectedImageIndex !== null && allImages[selectedImageIndex] && (
            <>
              <button 
                onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleDownload(allImages[selectedImageIndex]); }}
                title="Download Image"
                className="absolute right-10 top-4 rounded-sm opacity-70 cursor-pointer transition-opacity hover:opacity-100 focus:outline-none text-white z-50 flex items-center justify-center"
              >
                <Download className="h-4 w-4" />
                <span className="sr-only">Download</span>
              </button>

              <div className="relative flex flex-col items-center justify-center group mt-10">
                <img src={allImages[selectedImageIndex]} alt="Attachment full" className="max-h-[85vh] w-auto rounded-md object-contain" />

              {allImages.length > 1 && (
                <>
                  <button 
                    onClick={(e) => { e.stopPropagation(); setSelectedImageIndex((prev) => prev! === 0 ? allImages.length - 1 : prev! - 1); }}
                    className="absolute left-2 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur transition hover:bg-black/70 shadow-md"
                  >
                    <ChevronLeft className="h-6 w-6" />
                  </button>
                  <button 
                    onClick={(e) => { e.stopPropagation(); setSelectedImageIndex((prev) => prev! === allImages.length - 1 ? 0 : prev! + 1); }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur transition hover:bg-black/70 shadow-md"
                  >
                    <ChevronRight className="h-6 w-6" />
                  </button>
                </>
              )}
            </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

