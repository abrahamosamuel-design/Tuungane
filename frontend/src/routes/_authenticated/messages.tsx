import { createFileRoute, Outlet, useMatchRoute, useParams, Link } from "@tanstack/react-router";
import { useEffect, useState, createContext, useContext } from "react";
import { MessageSquare, Briefcase, ShieldCheck, Search } from "lucide-react";
import { useMyCounts } from "@/components/Header";
import { useAuth } from "@/hooks/use-auth";
import { apiClient } from "@/lib/api";
import { Avatar } from "@/components/social/Avatar";
import { timeAgo } from "@/lib/format";
import { EmptyState } from "@/components/EmptyState";

type Tab = "messages" | "booked";

export type MessagesOutletContext = {
  tab: Tab;
  setTab: (t: Tab) => void;
  isRoot: boolean;
  hasId: boolean;
};

export const MessagesContext = createContext<MessagesOutletContext | null>(null);

export function useMessagesContext() {
  const ctx = useContext(MessagesContext);
  if (!ctx) throw new Error("useMessagesContext must be used within MessagesLayout");
  return ctx;
}

type Row = {
  id: string;
  service_request_id: string | null;
  customer_id: string;
  provider_id: string;
  status: string;
  last_message_at: string;
  last_message_preview: string | null;
  customer_unread_count: number;
  provider_unread_count: number;
};
type Profile = { id: string; full_name: string; avatar_url: string | null };
type Req = { id: string; service_needed: string; title: string | null };

export const Route = createFileRoute("/_authenticated/messages")({
  staticData: { hideHeaderOnMobile: true },
  head: () => ({ meta: [{ title: "Messages & Booked Jobs — Tuungane" }] }),
  component: MessagesLayout,
});

function MessagesLayout() {
  const [tab, setTab] = useState<Tab>("messages");
  const counts = useMyCounts();
  const matchRoute = useMatchRoute();
  const isRoot = !!matchRoute({ to: "/messages", exact: true });
  const params = useParams({ strict: false }) as any;
  const hasId = !!params.id;
  const chatViewport = useMobileChatViewport(hasId);
  const { user } = useAuth();

  const [rows, setRows] = useState<Row[]>([]);
  const [profiles, setProfiles] = useState<Map<string, Profile>>(new Map());
  const [requests, setRequests] = useState<Map<string, Req>>(new Map());
  const [msgLoaded, setMsgLoaded] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!user) return;
    let active = true;
    const load = async () => {
      try {
        const { data } = await apiClient<{ data: any[] }>("/messages");
        if (!active) return;
        let list = Array.isArray(data) ? data : (data?.data || []);
        setRows(list as Row[]);
        const pMap = new Map<string, Profile>();
        const rMap = new Map<string, Req>();
        for (const r of list) {
          if (r.otherProfile) pMap.set(r.otherProfile.id, r.otherProfile);
          if (r.request) rMap.set(r.request.id, r.request);
        }
        setProfiles(pMap);
        setRequests(rMap);
        setMsgLoaded(true);
      } catch (err) {
        console.error("Failed to load messages", err);
      }
    };
    load();
    const interval = setInterval(load, 10000);
    return () => { active = false; clearInterval(interval); };
  }, [user?.id]);

  return (
    <div
      className={`flex flex-col bg-background lg:static lg:h-[calc(100dvh-64px)] ${hasId ? "fixed inset-x-0 top-0 z-[60] h-[100dvh] lg:z-auto" : "h-[calc(100dvh-84px)]"}`}
      style={chatViewport ? { height: chatViewport.height, transform: `translateY(${chatViewport.top}px)` } : undefined}
    >
      {/* ─── TOP HEADER ─── */}
      <div className={`${hasId ? 'hidden lg:block' : 'block'} bg-background lg:bg-transparent`}>
        <div className="mx-auto max-w-7xl px-4 pt-5 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-3">
            <h1 className="tg-title">Messages</h1>
            <div role="tablist" className="flex gap-2">
              <Link to="/messages" role="tab" aria-selected={tab === "messages"} data-active={tab === "messages"}
                onClick={() => setTab("messages")} className="tg-chip flex items-center gap-1.5">
                <MessageSquare className="h-4 w-4" />Chats
              </Link>
              <Link to="/messages" role="tab" aria-selected={tab === "booked"} data-active={tab === "booked"}
                onClick={() => setTab("booked")} className="tg-chip relative flex items-center gap-1.5">
                <Briefcase className="h-4 w-4" />Booked jobs
                {counts.activeRequests > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-orange ring-2 ring-background" />
                )}
              </Link>
            </div>
          </div>
          {tab === "messages" && !hasId && (
            <label className="tg-search mt-3 lg:hidden">
              <Search className="h-[17px] w-[17px] text-muted-foreground" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search conversations" aria-label="Search conversations" />
            </label>
          )}
        </div>
      </div>

      {/* ─── MAIN CONTENT ─── */}
      <MessagesContext.Provider value={{ tab, setTab, isRoot, hasId }}>
        <main className={`flex flex-col flex-1 min-h-0 w-full max-w-7xl mx-auto ${tab === 'messages' ? 'px-0 lg:px-8 py-0 lg:py-4' : 'px-4 sm:px-6 lg:px-8 py-4'}`}>
          {tab === "messages" ? (
            <div className="flex-1 min-h-0 w-full bg-white lg:mt-3 lg:rounded-2xl flex flex-col lg:flex-row overflow-hidden">
              {/* LEFT COLUMN: Conversation List */}
              <aside className={`w-full lg:w-96 shrink-0 border-r-0 lg:border-r border-border-hairline flex-col bg-surface-container-lowest ${hasId ? 'hidden lg:flex' : 'flex'}`}>
                <div className="space-y-2.5 p-3">
                  <label className="tg-search hidden lg:flex">
                    <Search className="h-[17px] w-[17px] text-muted-foreground" />
                    <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search conversations" aria-label="Search conversations" />
                  </label>
                  <div className="flex items-center gap-2 rounded-xl bg-green-soft px-3 py-2 text-[13px] text-[#166534]">
                    <ShieldCheck className="h-4 w-4 shrink-0" />
                    <span>For safety, keep communication on Tuungane.</span>
                  </div>
                </div>
                <div className="scrollbar-none flex-1 divide-y-[0.5px] divide-[rgba(60,60,67,0.16)] overflow-y-auto">
                  {!msgLoaded && <p className="p-4 text-sm text-muted-foreground">Loading…</p>}
                  {msgLoaded && rows.length === 0 && (
                    <div className="p-4">
                      <EmptyState
                        icon={MessageSquare}
                        title="No conversations yet"
                        description="Message a provider from their profile or a service listing to start a conversation."
                        action={{ label: "Browse services", to: "/services" }}
                      />
                    </div>
                  )}
                  {rows.filter((r) => {
                    const t = query.trim().toLowerCase();
                    if (!t) return true;
                    const oid = r.customer_id === user?.id ? r.provider_id : r.customer_id;
                    const o = profiles.get(oid);
                    return `${o?.full_name ?? ""} ${r.last_message_preview ?? ""}`.toLowerCase().includes(t);
                  }).map((r) => {
                    const otherId = r.customer_id === user?.id ? r.provider_id : r.customer_id;
                    const other = profiles.get(otherId);
                    const req = r.service_request_id ? requests.get(r.service_request_id) : null;
                    const unread = r.customer_id === user?.id ? r.customer_unread_count : r.provider_unread_count;
                    const isActive = params.id === r.id;
                    
                    return (
                      <Link key={r.id} to="/messages/$id" params={{ id: r.id }} className={`flex w-full min-w-0 items-center gap-3 px-4 py-3 transition-colors ${isActive ? 'bg-orange-soft' : 'hover:bg-black/[0.02]'}`}>
                        <div className="relative shrink-0">
                          <Avatar name={other?.full_name ?? "User"} url={other?.avatar_url ?? null} size={50} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-baseline justify-between mb-0.5">
                            <span className="truncate text-[16px] font-bold">{other?.full_name ?? "User"}</span>
                            <span className={`shrink-0 text-[13px] ${unread > 0 ? "font-semibold text-orange-ink" : "text-muted-foreground"}`}>{timeAgo(r.last_message_at)}</span>
                          </div>
                          {req && (
                            <div className="inline-flex items-center gap-1 text-[11px] font-medium text-outline mb-1 truncate max-w-full">
                              <span className="truncate">Re: {req.title ?? req.service_needed}</span>
                            </div>
                          )}
                          <p className={`line-clamp-1 text-[15px] ${unread > 0 ? 'font-medium text-foreground' : 'text-muted-foreground'}`}>{r.last_message_preview ?? "Start the conversation"}</p>
                        </div>
                        {unread > 0 && (
                          <div className="shrink-0 self-center ml-2">
                            <span className="flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-orange px-1.5 text-[10px] font-bold text-white shadow-sm">{unread}</span>
                          </div>
                        )}
                      </Link>
                    );
                  })}
                </div>
              </aside>
              
              {/* RIGHT COLUMN: Active Chat (Outlet) */}
              <section className={`flex-1 ${hasId ? 'flex' : 'hidden lg:flex'} flex-col bg-surface-container-lowest min-h-0`}>
                <Outlet />
              </section>
            </div>
          ) : (
            /* Booked Jobs Tab */
            <Outlet />
          )}
        </main>
      </MessagesContext.Provider>
    </div>
  );
}

/**
 * On phones, pins the open chat to the *visible* viewport so the on-screen keyboard
 * only pushes up the composer — the header and thread stay put, and the page itself
 * never scrolls behind the chat.
 */
function useMobileChatViewport(active: boolean) {
  const [vp, setVp] = useState<{ height: number; top: number } | null>(null);
  useEffect(() => {
    if (!active || typeof window === "undefined") { setVp(null); return; }
    const mq = window.matchMedia("(min-width: 1024px)");
    const vv = window.visualViewport;
    const update = () => {
      if (mq.matches) { setVp(null); return; }
      const height = vv ? vv.height : window.innerHeight;
      const top = vv ? vv.offsetTop : 0;
      setVp({ height, top });
      // Undo any scroll the browser does to "reveal" the focused input.
      if (window.scrollY !== 0) window.scrollTo(0, 0);
    };
    update();
    const html = document.documentElement;
    const prevOverflow = document.body.style.overflow;
    const prevHtmlOverflow = html.style.overflow;
    document.body.style.overflow = "hidden";
    html.style.overflow = "hidden";
    vv?.addEventListener("resize", update);
    vv?.addEventListener("scroll", update);
    window.addEventListener("resize", update);
    mq.addEventListener?.("change", update);
    return () => {
      vv?.removeEventListener("resize", update);
      vv?.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      mq.removeEventListener?.("change", update);
      document.body.style.overflow = prevOverflow;
      html.style.overflow = prevHtmlOverflow;
    };
  }, [active]);
  return vp;
}
