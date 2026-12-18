import { Link, useLocation } from "@tanstack/react-router";
import { Home, Newspaper, User as UserIcon, LayoutGrid, Plus } from "lucide-react";
import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { CreateChoiceSheet } from "@/components/CreateChoiceSheet";
import { cn } from "@/lib/utils";

/** iOS-style translucent tab bar with a centre Create button. Mobile only. */
export function MobileBottomNav() {
  const { user } = useAuth();
  const location = useLocation();
  const [createOpen, setCreateOpen] = useState(false);
  const path = location.pathname;

  const isHome = path === "/" || path.startsWith("/services") || path.startsWith("/service/");
  const isFeed = path.startsWith("/feed") || path.startsWith("/dashboard") || path.startsWith("/posts");
  const isCategories = path.startsWith("/categories");
  const isProfile =
    !!user && (path.startsWith(`/u/${user.id}`) || path.startsWith("/me") || path.startsWith("/affiliate") || path.startsWith("/promote") || path.startsWith("/settings"));

  return (
    <>
      <nav
        aria-label="Tabs"
        className="tg-glass fixed inset-x-0 bottom-0 z-40 border-t-[0.5px] border-[rgba(60,60,67,0.2)] pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <div className="mx-auto grid h-[64px] w-full max-w-md grid-cols-5 items-start pt-[7px]">
          <Tab to="/" label="Home" icon={<Home className="h-[22px] w-[22px]" />} active={isHome} />
          <Tab to="/feed" label="Feed" icon={<Newspaper className="h-[22px] w-[22px]" />} active={isFeed} />
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => (user ? setCreateOpen(true) : window.location.assign("/login"))}
              aria-label="Create"
              className="-mt-1 flex h-[52px] w-[52px] items-center justify-center rounded-full bg-orange text-white shadow-[0_6px_16px_rgba(232,89,12,0.35)] transition-transform active:scale-95"
            >
              <Plus className="h-[26px] w-[26px]" strokeWidth={2.5} />
            </button>
          </div>
          <Tab to="/categories" label="Categories" icon={<LayoutGrid className="h-[22px] w-[22px]" />} active={isCategories} />
          {user ? (
            <Tab to={`/u/${user.id}`} label="Profile" icon={<UserIcon className="h-[22px] w-[22px]" />} active={isProfile} />
          ) : (
            <Tab to="/login" label="Log in" icon={<UserIcon className="h-[22px] w-[22px]" />} active={path.startsWith("/login")} />
          )}
        </div>
      </nav>
      <CreateChoiceSheet open={createOpen} onClose={() => setCreateOpen(false)} />
      <div className="h-[84px] md:hidden" aria-hidden />
    </>
  );
}

function Tab({ to, icon, label, active }: { to: string; icon: React.ReactNode; label: string; active: boolean }) {
  return (
    <Link
      to={to as never}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex min-h-11 flex-col items-center gap-[3px] text-[10px] font-semibold",
        active ? "text-orange-ink" : "text-[#6B7079]",
      )}
    >
      {icon}
      {label}
    </Link>
  );
}
