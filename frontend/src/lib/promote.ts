// Promote & Earn — API types and helpers. 1 credit = UGX 1,000.
import { apiClient } from "@/lib/api";

export const UGX_PER_CREDIT = 1000;
export const ugx = (n: number | null | undefined) => `UGX ${Math.round(n ?? 0).toLocaleString()}`;
export const creditsUgx = (credits: number) => ugx(Math.round(credits * UGX_PER_CREDIT));
/** Credits have one decimal place: 42, 4.3, 0.1 */
export const fmtCr = (n: number | null | undefined) => (Math.round((n ?? 0) * 10) / 10).toLocaleString(undefined, { maximumFractionDigits: 1 });
/** How to show a reward: whole credits as credits, part credits (e.g. UGX 100) in shillings. */
export function rewardText(credits: number) {
  const whole = credits >= 1 && Number.isInteger(Math.round(credits * 10) / 10);
  return whole
    ? { big: fmtCr(credits), unit: `credit${credits === 1 ? "" : "s"} per enquiry`, ugx: ugx(credits * UGX_PER_CREDIT), whole: true }
    : { big: ugx(Math.round(credits * UGX_PER_CREDIT)), unit: "per enquiry", ugx: ugx(Math.round(credits * UGX_PER_CREDIT)), whole: false };
}
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export type PeSummary = {
  available: number;
  pending: number;
  paying_out: number;
  earned_total: number;
  enquiries: number;
  active_campaigns: number;
};

export type PeCampaign = {
  id: string;
  title: string;
  cover_url: string | null;
  service_id: string | null;
  area: string;
  provider: { id: string; name: string; avatar_url: string | null };
  reward_per_enquiry: number;
  bonus_per_customer: number;
  pool_credits: number;
  credits_left: number;
  ends_at: string | null;
  status: "pending_payment" | "active" | "paused" | "ended" | "rejected";
  end_reason: string | null;
  my_link: { id: string; code: string; visits: number } | null;
  rules?: { approve_hours: number; attribution_days: number; min_withdraw_credits: number; customer_bonuses: boolean };
};

export type PeMine = PeCampaign & {
  stats: { visits: number; enquiries: number; pending: number; customers: number; earned: number; not_approved: number };
  last_rejection: { reason: string; at: string } | null;
};

export type PeHistory = {
  id: string;
  type: "enquiry" | "customer" | "withdrawal";
  status: string;
  credits: number;
  reason: string | null;
  title: string;
  at: string;
  approve_after?: string | null;
};

export type PeWallet = PeSummary & {
  bought: number;
  min_withdraw_credits: number;
  approve_hours: number;
  paying_out_to: string | null;
  last_account: { method: "mtn" | "airtel"; account: string } | null;
  history: PeHistory[];
};

export type PeLeaderRow = { rank: number; id: string; me: boolean; name: string; avatar_url: string | null; area: string; credits: number; customers: number };
export type PeLeaderboard = {
  scope: "area" | "all" | "campaign";
  area: string | null;
  top: PeLeaderRow[];
  me: PeLeaderRow | null;
  behind_next: number;
  level: { name: string; next: string | null; need: number; progress: number };
};

export type PeEnquiry = {
  id: string;
  status: "pending" | "approved" | "flagged";
  reason: string | null;
  method: string | null;
  created_at: string;
  approve_after: string | null;
  customer: { name: string; avatar_url: string | null };
  promoter: { name: string };
  customer_bonus: { credits: number; sale_type: string } | null;
};

export type PeProviderCampaign = {
  id: string;
  title: string;
  cover_url: string | null;
  area: string;
  budget_ugx: number;
  pool_credits: number;
  fee_credits: number;
  reward_per_enquiry: number;
  bonus_per_customer: number;
  duration_days: number;
  status: PeCampaign["status"];
  end_reason: string | null;
  starts_at: string | null;
  ends_at: string | null;
  refunded_credits: number;
  committed: number;
  enquiries?: number | PeEnquiry[];
  customers?: number;
  payment_reference: string;
  created_at: string;
};

export type PeProviderDetail = Omit<PeProviderCampaign, "enquiries"> & {
  stats: { promoters: number; visits: number; enquiries: number; customers: number };
  enquiries: PeEnquiry[];
};

export type PeReport = {
  title: string;
  starts_at: string | null;
  ends_at: string | null;
  status: string;
  visits: number;
  enquiries: number;
  customers: number;
  spent_ugx: number;
  pool_ugx: number;
  cost_per_enquiry_ugx: number | null;
  cost_per_customer_ugx: number | null;
  conversion: number | null;
  best_promoters: { name: string; avatar_url: string | null; enquiries: number; customers: number; credits: number }[];
};

export const REJECT_REASON: Record<string, string> = {
  already_customer: "this person had already contacted the provider before your link",
  self_referral: "rewards can’t come from your own account or business",
  new_account: "the customer’s account was brand new",
  burst: "too many enquiries arrived at once",
  pair_pattern: "this looked like a swap between two accounts",
  provider_report: "the provider reported a problem",
  never_replied: "the customer never replied to the provider",
  admin: "Tuungane’s review didn’t approve it",
};
export const rejectReason = (r: string | null | undefined) => (r && REJECT_REASON[r]) || "it didn’t meet the campaign rules";

export const fmtDay = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" }) : "—";
export const hoursLeft = (iso?: string | null) => {
  if (!iso) return 0;
  return Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 3600000));
};
export const ago = (iso: string) => {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 60) return `${Math.max(1, m)} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return d === 1 ? "Yesterday" : new Date(iso).toLocaleDateString(undefined, { weekday: "short" });
};

// Links & sharing ------------------------------------------------------------
export const linkUrl = (code: string) =>
  `${typeof window !== "undefined" ? window.location.origin : "https://tuungane.com"}/r/${code}`;
export const linkLabel = (code: string) => linkUrl(code).replace(/^https?:\/\//, "");
export const suggestedMessage = (c: Pick<PeCampaign, "title" | "provider" | "area">, url: string) =>
  `Looking for ${c.title.toLowerCase()}${c.area ? ` in ${c.area.split("·")[0].trim()}` : ""}? ${c.provider.name} is on Tuungane — message them here 👇\n${url}`;
export const whatsappHref = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;
export const facebookHref = (url: string) => `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`;

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

// A guest opened a promoter link: remember it, attach it once they sign in -----------------
const REF_KEY = "tg_pe_ref";
const REF_DAYS = 30;
export function rememberRef(code: string) {
  try {
    localStorage.setItem(REF_KEY, JSON.stringify({ code, at: Date.now() }));
  } catch {
    /* ignore */
  }
}
export async function flushRef() {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(REF_KEY);
  } catch {
    return;
  }
  if (!raw) return;
  try {
    const { code, at } = JSON.parse(raw) as { code: string; at: number };
    if (code && Date.now() - at < REF_DAYS * 864e5) await apiClient.post("/promote/attribute", { code });
  } catch {
    /* try again next time */
    return;
  }
  try {
    localStorage.removeItem(REF_KEY);
  } catch {
    /* ignore */
  }
}

// Query keys ------------------------------------------------------------------
export const peKeys = {
  summary: (uid?: string) => ["pe-summary", uid] as const,
  campaigns: (uid?: string, area?: string, sort?: string) => ["pe-campaigns", uid, area, sort] as const,
  campaign: (id: string) => ["pe-campaign", id] as const,
  mine: (uid?: string) => ["pe-mine", uid] as const,
  wallet: (uid?: string) => ["pe-wallet", uid] as const,
  leaderboard: (uid?: string, scope?: string) => ["pe-leaderboard", uid, scope] as const,
  provider: (uid?: string) => ["pe-provider", uid] as const,
  providerCampaign: (id: string) => ["pe-provider-campaign", id] as const,
  report: (id: string) => ["pe-report", id] as const,
  admin: () => ["pe-admin"] as const,
};

export function campaignStatus(c: { status: PeCampaign["status"]; end_reason: string | null }) {
  switch (c.status) {
    case "pending_payment": return { t: "Waiting for payment", cls: "bg-[#FFF7E6] text-[#92400E]" };
    case "active": return { t: "Live", cls: "bg-[#EAF6EE] text-[#166534]" };
    case "paused": return { t: "Paused", cls: "bg-[#EEF2F8] text-navy" };
    case "rejected": return { t: "Cancelled", cls: "bg-[#FDECEC] text-[#B91C1C]" };
    default: return { t: c.end_reason === "budget" ? "Budget used up" : "Ended", cls: "bg-[#EEF2F8] text-navy" };
  }
}
