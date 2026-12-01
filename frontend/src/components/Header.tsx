import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { MessageCircle, Plus, Search } from "lucide-react";
import { useState } from "react";
import { NotificationsBell } from "./NotificationsBell";
import { apiClient } from "@/lib/api";
import { PushPrompt } from "./PushPrompt";
import { useAuth } from "@/hooks/use-auth";
import { listSkillHref } from "@/lib/cta";
import { Avatar, Wordmark } from "@/components/tg";
import { cn } from "@/lib/utils";

type NavItem = { to: string; label: string; exact?: boolean };
const NAV_AUTHED: NavItem[] = [
  { to: "/", label: "Home", exact: true },
  { to: "/feed", label: "Feed" },
  { to: "/categories", label: "Categories" },
  { to: "/services", label: "All services" },
];
const NAV_GUEST: NavItem[] = [
  { to: "/services", label: "Find services" },
  { to: "/categories", label: "Categories" },
  { to: "/trust", label: "Trust & safety" },
  { to: "/about", label: "About" },
];

/**
 * Translucent app header. Full bar on desktop; compact bar on mobile for
 * screens that don't draw their own large-title header.
 */
export function Header() {
  const { user, loading } = useAuth();
  const location = useLocation();
  const nav = useNavigate();
  const [q, setQ] = useState("");
  const items = user ? NAV_AUTHED : NAV_GUEST;

  const isActive = (to: string, exact?: boolean) =>
    exact ? location.pathname === to : location.pathname === to || location.pathname.startsWith(to + "/");

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    nav({ to: "/services", search: { q: q.trim() } as never });
  };

  return (
    <header className="tg-glass relative z-50 border-b-[0.5px] border-[rgba(60,60,67,0.16)]">
      <PushPrompt />
      {/* Mobile compact bar */}
      <div className="flex h-14 items-center justify-between px-4 md:hidden">
        <Link to="/" aria-label="Tuungane home">
          <Wordmark size={19} ring="#F2F2F7" />
        </Link>
        {loading ? null : user ? (
          <div className="flex items-center gap-2">
            <MessagesIconLink />
            <NotificationsBell />
          </div>
        ) : (
          <div className="flex items-center gap-1.5">
            <Link to="/login" className="flex h-9 items-center px-3 text-[15px] font-semibold text-navy">
              Log in
            </Link>
            <Link to="/login" search={{ tab: "signup" } as never} className="tg-btn h-9 rounded-full px-3.5 text-[15px]">
              Join free
            </Link>
          </div>
        )}
      </div>

      {/* Desktop bar */}
      <div className="mx-auto hidden min-h-16 max-w-[1320px] flex-wrap items-center gap-5 px-6 md:flex">
        <Link to="/" aria-label="Tuungane home">
          <Wordmark size={22} ring="#F9F9FB" />
        </Link>
        <nav className="flex flex-wrap gap-0.5" aria-label="Main">
          {items.map((n) => (
            <Link
              key={n.to}
              to={n.to as never}
              className={cn(
                "rounded-[10px] px-3 py-2 text-[15px] font-medium text-[#3A3F47] transition-colors hover:bg-[rgba(11,31,58,0.06)] hover:text-navy",
                isActive(n.to, n.exact) && "bg-[rgba(11,31,58,0.06)] font-semibold text-navy",
              )}
            >
              {n.label}
            </Link>
          ))}
        </nav>
        {user ? (
          <form onSubmit={submitSearch} className="tg-search h-10 max-w-[420px] min-w-[200px] flex-1" role="search">
            <Search className="h-[18px] w-[18px]" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search services, providers, requests"
              aria-label="Search"
              className="!text-[15px]"
            />
          </form>
        ) : null}
        <div className="ml-auto flex items-center gap-2">
          {loading ? null : user ? (
            <>
              <Link to={listSkillHref(user) as never} className="tg-btn h-10 rounded-full px-4 text-[15px]">
                <Plus className="h-[18px] w-[18px]" />
                List your service
              </Link>
              <MessagesIconLink />
              <NotificationsBell />
              <Link to="/u/$id" params={{ id: user.id }} aria-label="Your profile" className="rounded-full">
                <Avatar name={(user.user_metadata as any)?.full_name || user.email} src={(user.user_metadata as any)?.avatar_url} size={36} />
              </Link>
            </>
          ) : (
            <>
              <Link to="/login" className="tg-btn-2 h-10 rounded-full bg-transparent text-[15px]">
                Log in
              </Link>
              <Link to="/login" search={{ tab: "signup" } as never} className="tg-btn h-10 rounded-full px-[18px] text-[15px]">
                Join free
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

export function useMyCounts() {
  const { user } = useAuth();
  const { data } = useQuery({
    queryKey: ["my_counts", user?.id],
    queryFn: async () => {
      if (!user) return { notifications: 0, activeRequests: 0, unreadMessages: 0 };
      try {
        const res = await apiClient.get("/profiles/me/counts");
        return res.data || { notifications: 0, activeRequests: 0, unreadMessages: 0 };
      } catch {
        return { notifications: 0, activeRequests: 0, unreadMessages: 0 };
      }
    },
    enabled: !!user,
    refetchInterval: 30000,
  });
  return data || { notifications: 0, activeRequests: 0, unreadMessages: 0 };
}

export function MessagesIconLink({ className }: { className?: string }) {
  const counts = useMyCounts();
  const n = counts.unreadMessages || 0;
  return (
    <Link
      to="/messages"
      aria-label={n > 0 ? `Messages, ${n} unread` : "Messages"}
      className={cn("tg-ibtn relative", className)}
    >
      <MessageCircle className="h-5 w-5" />
      {n > 0 && <span className="absolute right-[7px] top-[6px] h-[9px] w-[9px] rounded-full bg-orange ring-2 ring-white" />}
    </Link>
  );
}
