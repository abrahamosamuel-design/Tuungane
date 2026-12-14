import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  Settings, Camera, Loader2, Coins, Zap, Sparkles, ClipboardList, Star, Link2, Bell, Lock,
  Eye, MessageSquare, LogOut, CheckCircle2, ChevronRight, Heart,
} from "lucide-react";
import { apiClient } from "@/lib/api";
import { Avatar, GroupList, ListRow, Pill } from "@/components/tg";
import { useMyCounts } from "@/components/Header";
import { useSavedServices } from "@/components/tg/listings";

type Props = {
  userId: string;
  name: string;
  avatarUrl: string | null;
  bio: string | null;
  locationLine: string;
  isProvider: boolean;
  verified: boolean;
  identityVerified: boolean;
  avgRating: number;
  totalReviews: number;
  balance: number;
  uploadingAvatar: boolean;
  onAvatarFile: (f: File) => void;
  onPublicPreview: () => void;
  onSignOut: () => void;
};

export function OwnProfileHub(p: Props) {
  const counts = useMyCounts();
  const saved = useSavedServices();

  const { data: myServices = [] } = useQuery({
    queryKey: ["my-services", p.userId],
    queryFn: async () => {
      const res = await apiClient<{ data: any[] }>("/services/me");
      return res.data || [];
    },
    staleTime: 30_000,
  });

  const { data: newJobs = 0 } = useQuery({
    queryKey: ["my-jobs-new-count", p.userId],
    queryFn: async () => {
      const res = await apiClient<{ data: any[] }>("/direct-bookings/me");
      return (res.data || []).filter((b) => b.provider_id === p.userId && b.status === "requested").length;
    },
    staleTime: 30_000,
  });

  const { data: aff } = useQuery({
    queryKey: ["affiliate-summary", p.userId],
    queryFn: async () => {
      try {
        const res = await apiClient<{ data: { earned_month: number; available: number } }>("/affiliate/summary");
        return res.data;
      } catch {
        return null;
      }
    },
    staleTime: 60_000,
  });

  const activeBoosts = myServices.filter((s: any) => s.boost_expires_at && new Date(s.boost_expires_at) > new Date()).length;

  // Profile strength — each step is something the user can actually fix.
  const steps: { done: boolean; weight: number; hint: string }[] = [
    { done: !!p.avatarUrl, weight: 15, hint: "Add a profile photo" },
    { done: !!p.name.trim(), weight: 10, hint: "Add your name" },
    { done: !!(p.bio && p.bio.trim().length >= 20), weight: 15, hint: "Write a short bio" },
    { done: !!p.locationLine, weight: 15, hint: "Add your location" },
    { done: myServices.length > 0, weight: 20, hint: "List your first service" },
    { done: p.identityVerified, weight: 15, hint: "Verify your phone" },
    { done: p.verified, weight: 10, hint: "Request verification" },
  ];
  const strength = steps.reduce((s, x) => s + (x.done ? x.weight : 0), 0);
  const nextStep = steps.find((x) => !x.done);

  return (
    <div className="min-h-screen bg-background pb-28">
      <div className="mx-auto max-w-2xl">
        <div className="flex items-center justify-between px-4 pt-5">
          <h1 className="tg-title">Profile</h1>
          <Link to="/settings" aria-label="Settings" className="tg-ibtn">
            <Settings className="h-5 w-5" />
          </Link>
        </div>

        <div className="tg-card mx-4 mt-3.5 flex flex-col gap-3.5 p-4">
          <div className="flex items-center gap-3.5">
            <label className="relative cursor-pointer" aria-label="Change profile photo">
              <Avatar name={p.name} src={p.avatarUrl} size={64} />
              <span className="absolute -bottom-0.5 -right-0.5 grid h-6 w-6 place-items-center rounded-full border-2 border-white bg-navy text-white">
                {p.uploadingAvatar ? <Loader2 className="h-3 w-3 animate-spin" /> : <Camera className="h-3 w-3" />}
              </span>
              <input type="file" accept="image/*" className="hidden" disabled={p.uploadingAvatar}
                onChange={(e) => { const f = e.target.files?.[0]; if (f) p.onAvatarFile(f); e.target.value = ""; }} />
            </label>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[20px] font-bold tracking-tight">{p.name || "Your name"}</div>
              <div className="truncate text-[14px] text-muted-foreground">
                {[p.locationLine, p.isProvider ? "Provider" : "Member"].filter(Boolean).join(" · ")}
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {p.identityVerified && (
                  <Pill tone="green"><CheckCircle2 className="h-3 w-3" />Phone verified</Pill>
                )}
                {p.verified && <Pill tone="navy"><CheckCircle2 className="h-3 w-3" />Verified provider</Pill>}
              </div>
            </div>
            <Link to="/me/edit" className="text-[15px] font-medium text-orange-ink">Edit</Link>
          </div>
          <div>
            <div className="flex justify-between text-[13px] font-semibold">
              <span>Profile strength</span>
              <span className="text-[#9A3412]">{strength}%</span>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#EFEFF4]">
              <div className="h-full rounded-full bg-orange transition-[width] duration-500" style={{ width: `${strength}%` }} />
            </div>
            {nextStep && (
              <div className="mt-1.5 text-[13px] text-muted-foreground">
                {nextStep.hint} to reach {Math.min(100, strength + nextStep.weight)}%
              </div>
            )}
          </div>
        </div>

        <div className="mx-4 mt-3 grid grid-cols-2 gap-3">
          <Link to="/me/credits" className="tg-card block p-3.5 transition-transform active:scale-[0.98]">
            <div className="flex items-center gap-1.5 text-[13px] font-semibold text-muted-foreground">
              <Coins className="h-4 w-4 text-orange-ink" />Credits
            </div>
            <div className="mt-1 text-[26px] font-bold tracking-tight text-navy">{(p.balance ?? 0).toLocaleString()}</div>
            <span className="text-[14px] font-semibold text-orange-ink">Buy credits</span>
          </Link>
          <Link to="/me/boost" className="tg-card block p-3.5 transition-transform active:scale-[0.98]">
            <div className="flex items-center gap-1.5 text-[13px] font-semibold text-muted-foreground">
              <Zap className="h-4 w-4 text-orange-ink" />Boosts
            </div>
            <div className="mt-1 text-[26px] font-bold tracking-tight text-navy">{activeBoosts} active</div>
            <span className="text-[14px] font-semibold text-orange-ink">Boost a listing</span>
          </Link>
        </div>

        <GroupList className="mx-4 mt-3">
          <ListRow to="/me/services" icon={<Sparkles className="h-[17px] w-[17px]" />} iconBg="#E8590C" label="My services"
            value={<span className="text-[15px] text-muted-foreground">{myServices.length}</span>} />
          <ListRow to="/me/jobs" icon={<ClipboardList className="h-[17px] w-[17px]" />} iconBg="#15803D" label="My jobs" badge={newJobs || undefined} />
          <ListRow to="/me/reviews" icon={<Star className="h-[17px] w-[17px]" />} iconBg="#B45309" label="Reviews"
            value={<span className="text-[15px] text-muted-foreground">{p.totalReviews > 0 ? `★ ${p.avgRating.toFixed(1)}` : "None yet"}</span>} />
          <ListRow to="/me/saved" icon={<Heart className="h-[17px] w-[17px]" />} iconBg="#DB2777" label="Saved"
            value={<span className="text-[15px] text-muted-foreground">{saved.count}</span>} />
          <ListRow to="/affiliate" icon={<Link2 className="h-[17px] w-[17px]" />} iconBg="#7C3AED" label="Promote & Earn"
            value={aff ? <span className="text-[13px] font-semibold text-[#166534]">UGX {Number(aff.earned_month || 0).toLocaleString()}</span> : undefined} />
          <ListRow to="/notifications" icon={<Bell className="h-[17px] w-[17px]" />} iconBg="#DC2626" label="Notifications" badge={counts.notifications || undefined} />
          <ListRow to="/me/privacy" icon={<Lock className="h-[17px] w-[17px]" />} iconBg="#64748B" label="Contact & privacy" />
        </GroupList>

        <GroupList className="mx-4 mt-3">
          <ListRow to="/messages" icon={<MessageSquare className="h-[17px] w-[17px]" />} iconBg="#0B1F3A" label="Messages" badge={counts.unreadMessages || undefined} />
          <ListRow onClick={p.onPublicPreview} icon={<Eye className="h-[17px] w-[17px]" />} iconBg="#0369A1" label="View public profile" sub="See what customers see" />
        </GroupList>

        <button type="button" onClick={p.onSignOut}
          className="tg-card mx-4 mt-3 flex w-[calc(100%-2rem)] items-center justify-center gap-2 py-3.5 text-[16px] font-medium text-[#B42318]">
          <LogOut className="h-4 w-4" /> Sign out
        </button>
      </div>
    </div>
  );
}

export function PublicPreviewBar({ onExit }: { onExit: () => void }) {
  return (
    <div className="tg-glass sticky top-0 z-40 flex items-center justify-between gap-3 border-b-[0.5px] border-[rgba(60,60,67,0.2)] px-4 py-2.5">
      <span className="flex items-center gap-2 text-[14px] font-semibold text-navy">
        <Eye className="h-4 w-4" /> Previewing your public profile
      </span>
      <button type="button" onClick={onExit} className="flex items-center gap-1 text-[15px] font-semibold text-orange-ink">
        Done <ChevronRight className="h-4 w-4" />
      </button>
    </div>
  );
}
