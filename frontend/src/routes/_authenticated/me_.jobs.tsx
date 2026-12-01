import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { MessageSquare, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { apiClient } from "@/lib/api";
import { useAuth } from "@/hooks/use-auth";
import { startDirectConversation } from "@/lib/messaging";
import { Avatar, BackBar, EmptyCard, SkeletonBlock, Toast } from "@/components/tg";

export const Route = createFileRoute("/_authenticated/me_/jobs")({
  staticData: { hideHeaderOnMobile: true, hideBottomNavOnMobile: true },
  head: () => ({ meta: [{ title: "My jobs — Tuungane" }] }),
  component: MyJobsPage,
});

type Booking = {
  id: string;
  customer_id: string;
  provider_id: string;
  service_needed: string;
  description: string | null;
  price_total: number | null;
  price_unit?: string | null;
  quantity: number | null;
  status: "requested" | "accepted" | "in_progress" | "completed" | "cancelled" | "declined";
  created_at: string;
  updated_at: string;
  customer?: { full_name: string | null; avatar_url: string | null };
};

const TABS = [
  { key: "new", label: "New requests", statuses: ["requested"], empty: "New booking requests will show up here." },
  { key: "active", label: "Active", statuses: ["accepted", "in_progress"], empty: "Jobs you accept will show up here." },
  { key: "done", label: "Completed", statuses: ["completed"], empty: "Finished jobs will show up here." },
] as const;

const STATUS: Record<Booking["status"], { label: string; bg: string; fg: string }> = {
  requested: { label: "New", bg: "#FFF4D6", fg: "#854D0E" },
  accepted: { label: "Accepted", bg: "#EEF2F8", fg: "#0B1F3A" },
  in_progress: { label: "In progress", bg: "#EEF2F8", fg: "#0B1F3A" },
  completed: { label: "Completed", bg: "#EAF6EE", fg: "#166534" },
  declined: { label: "Declined", bg: "#F3F4F6", fg: "#3A3F47" },
  cancelled: { label: "Cancelled", bg: "#F3F4F6", fg: "#3A3F47" },
};

const ugx = (n: number | null | undefined) => (n ? `UGX ${Math.round(Number(n)).toLocaleString("en-UG")}` : "Not set");

function when(b: Booking) {
  const d = new Date(b.status === "requested" ? b.created_at : b.updated_at);
  const label = d.toLocaleDateString("en-UG", { day: "numeric", month: "short" });
  const prefix = { requested: "Requested", accepted: "Accepted", in_progress: "Started", completed: "Completed", declined: "Declined", cancelled: "Cancelled" }[b.status];
  return `${prefix} ${label}`;
}

function MyJobsPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const nav = useNavigate();
  const [tab, setTab] = useState(0);
  const [note, setNote] = useState("");
  const [accepting, setAccepting] = useState<string | null>(null);
  const [agreed, setAgreed] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const key = ["my-jobs", user?.id];

  const { data: jobs = [], isLoading } = useQuery({
    queryKey: key,
    queryFn: async () => {
      const res = await apiClient<{ data: Booking[] }>("/direct-bookings/me");
      return (res.data || []).filter((b) => b.provider_id === user?.id);
    },
    enabled: !!user,
  });

  const update = async (b: Booking, patch: { status: Booking["status"]; price_total?: number }, msg: string, toTab?: number) => {
    setBusy(b.id);
    try {
      await apiClient.patch(`/direct-bookings/${b.id}`, patch);
      qc.setQueryData<Booking[]>(key, (old = []) =>
        old.map((x) => (x.id === b.id ? { ...x, ...patch, updated_at: new Date().toISOString() } : x)));
      qc.invalidateQueries({ queryKey: ["my-jobs-new-count"] });
      setAccepting(null);
      setNote(msg);
      if (toTab != null) setTab(toTab);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not update job");
    } finally {
      setBusy(null);
    }
  };

  const message = async (b: Booking) => {
    try {
      const convId = await startDirectConversation(b.customer_id);
      nav({ to: "/messages/$id", params: { id: convId } });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not open chat");
    }
  };

  const current = TABS[tab];
  const list = jobs.filter((j) => (current.statuses as readonly string[]).includes(j.status));

  return (
    <div className="min-h-screen bg-background pb-16">
      <div className="mx-auto max-w-2xl">
        <BackBar to={user ? `/u/${user.id}` : "/"} label="Profile" />
        <div className="px-4 pt-0.5">
          <h1 className="tg-title">My jobs</h1>
          <div className="mt-1 text-[15px] text-muted-foreground">Bookings customers have made for your services.</div>
        </div>
        <div role="tablist" className="scrollbar-none flex gap-2 overflow-x-auto px-4 pt-4">
          {TABS.map((t, i) => {
            const n = jobs.filter((j) => (t.statuses as readonly string[]).includes(j.status)).length;
            return (
              <button key={t.key} role="tab" aria-selected={tab === i} data-active={tab === i}
                onClick={() => { setTab(i); setNote(""); }} className="tg-chip flex shrink-0 items-center gap-1.5">
                {t.label}
                {i === 0 && n > 0 && (
                  <span className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-orange px-1.5 text-[11px] text-white">{n}</span>
                )}
              </button>
            );
          })}
        </div>

        {note && <div className="mx-4 mt-3"><Toast>{note}</Toast></div>}

        <div className="flex flex-col gap-3 p-4">
          {isLoading && [0, 1].map((i) => <SkeletonBlock key={i} className="h-48" />)}
          {!isLoading && list.length === 0 && <EmptyCard title="Nothing here yet" sub={current.empty} />}
          {list.map((b) => {
            const st = STATUS[b.status];
            const name = b.customer?.full_name || "Customer";
            const value = agreed[b.id] ?? (b.price_total ? String(Math.round(Number(b.price_total))) : "");
            const isBusy = busy === b.id;
            return (
              <div key={b.id} className="tg-card flex flex-col gap-2.5 p-3.5">
                <div className="flex items-center gap-2.5">
                  <Avatar name={name} src={b.customer?.avatar_url} size={40} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[15px] font-semibold">{name}</div>
                    <div className="text-[13px] text-muted-foreground">{when(b)}</div>
                  </div>
                  <span className="rounded-xl px-2.5 py-1 text-[12px] font-bold" style={{ background: st.bg, color: st.fg }}>{st.label}</span>
                </div>
                <div>
                  <Link to="/direct-bookings/$id" params={{ id: b.id }} className="text-[17px] font-bold tracking-tight text-navy">{b.service_needed}</Link>
                  {b.quantity ? <div className="mt-0.5 text-[14px] text-muted-foreground">Quantity: {b.quantity}{b.price_unit ? ` ${b.price_unit}` : ""}</div> : null}
                  {b.description && <p className="mt-1.5 text-[14px] leading-relaxed text-[#3A3F47]">{b.description}</p>}
                </div>
                <div className="flex items-center justify-between rounded-xl bg-background px-3 py-2.5">
                  <span className="text-[14px] text-muted-foreground">{b.status === "requested" ? "Customer’s budget" : "Agreed price"}</span>
                  <span className="text-[16px] font-bold text-navy">{ugx(b.price_total)}</span>
                </div>

                {b.status === "requested" && (accepting === b.id ? (
                  <>
                    <label className="flex flex-col gap-1.5">
                      <span className="text-[13px] font-semibold text-muted-foreground">Final agreed price (UGX)</span>
                      <span className="flex h-[46px] items-center gap-2 rounded-xl bg-[rgba(118,118,128,0.1)] px-3">
                        <span className="font-semibold text-muted-foreground">UGX</span>
                        <input value={value} inputMode="numeric" autoFocus
                          onChange={(e) => setAgreed((a) => ({ ...a, [b.id]: e.target.value.replace(/[^0-9]/g, "") }))}
                          className="min-w-0 flex-1 bg-transparent text-[16px] outline-none" />
                      </span>
                    </label>
                    <div className="flex gap-2">
                      <button type="button" onClick={() => setAccepting(null)} className="tg-btn-2 h-11 flex-1 text-[15px]">Cancel</button>
                      <button type="button" disabled={isBusy || !Number(value)}
                        onClick={() => update(b, { status: "accepted", price_total: Number(value) }, `Job accepted at ${ugx(Number(value))} · the customer has been notified`, 1)}
                        className="tg-btn h-11 flex-[1.6] text-[15px] disabled:opacity-50">
                        {isBusy && <Loader2 className="h-4 w-4 animate-spin" />}Accept &amp; confirm price
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="flex gap-2">
                    <button type="button" disabled={isBusy} onClick={() => update(b, { status: "declined" }, "Request declined")}
                      className="tg-btn-2 h-11 flex-1 text-[15px]">Decline</button>
                    <button type="button" onClick={() => setAccepting(b.id)} className="tg-btn h-11 flex-[1.4] text-[15px]">Accept job</button>
                  </div>
                ))}

                {(b.status === "accepted" || b.status === "in_progress") && (
                  <div className="flex gap-2">
                    <button type="button" onClick={() => message(b)} className="tg-btn-2 h-11 flex-1 text-[15px]">
                      <MessageSquare className="h-[18px] w-[18px]" />Message
                    </button>
                    {b.status === "accepted" ? (
                      <button type="button" disabled={isBusy} onClick={() => update(b, { status: "in_progress" }, "Job started")}
                        className="tg-btn h-11 flex-[1.4] text-[15px]">{isBusy && <Loader2 className="h-4 w-4 animate-spin" />}Start job</button>
                    ) : (
                      <button type="button" disabled={isBusy} onClick={() => update(b, { status: "completed" }, "Marked as completed · the customer can now leave a review", 2)}
                        className="tg-btn h-11 flex-[1.4] text-[15px]">{isBusy && <Loader2 className="h-4 w-4 animate-spin" />}Mark as completed</button>
                    )}
                  </div>
                )}

                {b.status === "completed" && (
                  <div className="flex items-center justify-between">
                    <span className="text-[14px] text-[#3A3F47]">Finished job</span>
                    <Link to="/me/reviews" className="text-[14px] font-semibold text-orange-ink">View reviews</Link>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
