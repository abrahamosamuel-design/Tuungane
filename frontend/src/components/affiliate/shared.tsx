import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiClient } from "@/lib/api";
import { useAuth } from "@/hooks/use-auth";
import { BackBar } from "@/components/tg";

export type AffSummary = {
  earned_total: number;
  earned_month: number;
  available: number;
  pending: number;
  clicks_total: number;
  clicks_month: number;
  views_verified: number;
  links_active: number;
  min_withdrawal: number;
};

export type AffProduct = {
  id: string;
  title: string;
  description: string;
  image_url: string | null;
  destination_url: string;
  cpc_ugx: number;
  cpv_ugx: number;
  budget_ugx: number;
  spent_ugx: number;
  budget_left_ugx: number;
  status: "pending" | "active" | "paused" | "ended";
  owner_name?: string;
  owner_verified?: boolean;
  is_mine?: boolean;
  my_link?: { id: string; code: string } | null;
};

export type AffLink = {
  id: string;
  code: string;
  clicks: number;
  raw_clicks: number;
  earned_ugx: number;
  active: boolean;
  created_at: string;
  product: AffProduct | null;
  views_verified: number;
  posts_count?: number;
  posts_checking?: number;
};

export const fmt = (n: number | null | undefined) => Math.round(Number(n || 0)).toLocaleString("en-UG");
export const compact = (n: number) =>
  n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M` : n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k` : String(n);

export function trackingUrl(code: string) {
  const origin = typeof window !== "undefined" ? window.location.origin : "https://tuungane.com";
  return `${origin}/r/${code}`;
}
export function displayUrl(code: string) {
  return trackingUrl(code).replace(/^https?:\/\//, "");
}

export async function copyLink(code: string) {
  const url = trackingUrl(code);
  try {
    await navigator.clipboard.writeText(url);
    toast.success("Link copied");
  } catch {
    window.prompt("Copy your link", url);
  }
}

export async function shareLink(code: string, title: string) {
  const url = trackingUrl(code);
  if (navigator.share) {
    try { await navigator.share({ title, url }); } catch { /* cancelled */ }
  } else {
    copyLink(code);
  }
}

export function useAffSummary() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["affiliate-summary", user?.id],
    queryFn: async () => (await apiClient<{ data: AffSummary }>("/affiliate/summary")).data,
    enabled: !!user,
  });
}

export function AffHeader({ backTo, hideHow }: { backTo?: string; hideHow?: boolean }) {
  const { user } = useAuth();
  return (
    <BackBar
      to={backTo ?? (user ? `/u/${user.id}` : "/")}
      label={backTo ? "Promote & Earn" : "Profile"}
      right={hideHow ? undefined : <Link to="/affiliate/how" className="flex h-11 items-center px-2.5 text-[17px] text-orange-ink">How it works</Link>}
    />
  );
}

export function AffTabs({ current }: { current: "products" | "links" | "payouts" }) {
  const tabs = [
    { key: "products", label: "Products", to: "/affiliate" },
    { key: "links", label: "My links", to: "/affiliate/links" },
    { key: "payouts", label: "Payouts", to: "/affiliate/payouts" },
  ] as const;
  return (
    <div role="tablist" aria-label="Promote & Earn sections" className="flex gap-2 px-4 pt-4">
      {tabs.map((t) => (
        <Link key={t.key} to={t.to} role="tab" aria-selected={current === t.key} data-active={current === t.key}
          className="tg-chip flex items-center">{t.label}</Link>
      ))}
    </div>
  );
}

const PLATFORM_STYLE: Record<string, { abbr: string; bg: string; label: string }> = {
  tiktok: { abbr: "TT", bg: "#111111", label: "TikTok post" },
  instagram: { abbr: "IG", bg: "#C13584", label: "Instagram post" },
  facebook: { abbr: "FB", bg: "#1877F2", label: "Facebook post" },
  x: { abbr: "X", bg: "#000000", label: "X post" },
  youtube: { abbr: "YT", bg: "#FF0000", label: "YouTube video" },
  other: { abbr: "•", bg: "#5F6670", label: "Post" },
};
export function platformStyle(p: string) {
  return PLATFORM_STYLE[p] || PLATFORM_STYLE.other;
}
