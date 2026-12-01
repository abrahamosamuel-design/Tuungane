import { Link } from "@tanstack/react-router";
import { ChevronRight, Sparkles, X } from "lucide-react";
import { useEffect } from "react";
import { useAuth } from "@/hooks/use-auth";
import { listSkillHref } from "@/lib/cta";

/** Bottom sheet opened from the tab bar's + button. */
export function CreateChoiceSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user } = useAuth();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label="Create on Tuungane">
      <button aria-label="Close" onClick={onClose} className="absolute inset-0 bg-[rgba(11,31,58,0.45)] backdrop-blur-[2px] animate-in fade-in" />
      <div className="relative flex w-full max-w-md flex-col gap-3 rounded-t-[28px] bg-background px-4 pb-[calc(34px+env(safe-area-inset-bottom))] pt-2 shadow-[0_-10px_40px_rgba(0,0,0,0.2)] animate-in slide-in-from-bottom-8 duration-300 sm:rounded-[28px] sm:pb-6">
        <div className="mx-auto mb-1.5 h-[5px] w-9 rounded-full bg-[rgba(60,60,67,0.3)]" />
        <div className="flex items-start justify-between">
          <div>
            <div className="text-[13px] font-semibold text-orange-ink">What would you like to do?</div>
            <h2 className="mt-0.5 text-[26px] font-bold tracking-[-0.02em] text-navy">Create on Tuungane</h2>
          </div>
          <button onClick={onClose} aria-label="Close" className="flex h-8 w-8 items-center justify-center rounded-full bg-[rgba(118,118,128,0.14)] text-muted-foreground">
            <X className="h-4 w-4" strokeWidth={2.5} />
          </button>
        </div>
        <div className="tg-card overflow-hidden">
          <Link to={listSkillHref(user) as never} onClick={onClose} className="tg-row p-4">
            <span className="flex h-12 w-12 items-center justify-center rounded-[14px] bg-orange text-white">
              <Sparkles className="h-[22px] w-[22px]" />
            </span>
            <span className="flex-1">
              <span className="block text-[17px] font-semibold text-navy">List your service</span>
              <span className="block text-[14px] leading-snug text-muted-foreground">Offer your skills or promote your business.</span>
            </span>
            <ChevronRight className="h-[18px] w-[18px] text-[#A1A1AA]" />
          </Link>
        </div>
        <p className="mt-0.5 text-center text-[13px] text-muted-foreground">Free to join · Basic use stays free</p>
      </div>
    </div>
  );
}
