import { createFileRoute, useParams, Link, useNavigate, useRouter } from "@tanstack/react-router";
import { OwnProfileHub, PublicPreviewBar } from "@/components/profile/OwnProfileHub";
import { PublicProfileView, type PublicService } from "@/components/profile/PublicProfileView";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MapPin, Phone, BadgeCheck, Star, Share2, Camera, Users, ThumbsUp, ClipboardList, Pencil, Plus, ChevronRight, ArrowLeft, MessageSquare, Loader2, Wrench, Zap, Sparkles, Calendar, GraduationCap, LayoutDashboard, Coins, Settings, Briefcase, CheckCircle2, Clock, ImagePlus, ArrowRight, Info, Check, X as XIcon, LogOut, Eye } from "lucide-react";
import { useCreditWallet } from "@/hooks/use-credits";
import { RemovePhotoConfirm } from "@/components/RemovePhotoConfirm";
import { ManageServiceDialog, type ServiceForm } from "@/components/ManageServiceDialog";
import { ServiceRequestCard, type RequestWithParty } from "@/components/ServiceRequestCard";

import { apiClient } from "@/lib/api";
import { useAuth } from "@/hooks/use-auth";
import { useAuthGate } from "@/components/RequireAuthDialog";
import { Avatar } from "@/components/social/Avatar";

import { FollowButton } from "@/components/social/FollowButton";
import { PostComposer } from "@/components/social/PostComposer";
import { PostCard, type PostRow } from "@/components/social/PostCard";
import { RecommendDialog } from "@/components/social/RecommendDialog";
import { ReviewDialog } from "@/components/social/ReviewDialog";

import { SaveButton } from "@/components/social/SaveButton";

import { ClaimProfileDialog } from "@/components/ClaimProfileDialog";

import { TrustBadge } from "@/components/trust/TrustBadge";
import { useTrustBadge } from "@/hooks/use-trust-badges";
import { ReportProfileButton } from "@/components/trust/ReportProfileButton";
import { RequestServiceDialog } from "@/components/RequestServiceDialog";
import { VerifiedReviewBadge } from "@/components/VerifiedReviewBadge";
import { uploadMedia } from "@/lib/upload";
import { timeAgo } from "@/lib/format";

import { useCategory } from "@/hooks/use-categories";
import { formatSubcategory } from "@/lib/format-category";

import { toast } from "sonner";
import { useActiveBoosts } from "@/hooks/use-boosts";
import { BoostBadge } from "@/components/BoostBadge";
import { BoostButton } from "@/components/BoostButton";
import { MobileActionBar } from "@/components/MobileActionBar";
import { ContactProviderModal } from "@/components/ContactProviderModal";
import { EditProfileDialog } from "@/components/EditProfileDialog";
import { PriceGuideCard, PriceGuideEmptyOwner, PriceGuideChip } from "@/components/PriceGuide";
import type { PriceType, PriceGuide } from "@/lib/price-guide";
import { ContactOptionsUnlocked } from "@/components/ContactOptionsUnlocked";
import { ProviderQuickContact } from "@/components/ProviderQuickContact";
import { useContactGate, getRevealablePhone, logContactClick } from "@/hooks/use-contact-gate";
import { IdentityBadges } from "@/components/profile/IdentityBadges";
import { fetchIdentityStatus, type IdentityStatus } from "@/lib/profile-badges";



import { RouteErrorCard, RouteNotFoundCard } from "@/lib/route-boundaries";
import { CategoryScroll } from "@/components/CategoryScroll";
import { ServiceVerticalList } from "@/components/ServiceVerticalList";

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { c: string; label: string; icon: React.ReactNode }> = {
    pending:   { c: "bg-orange/15 text-orange",           label: "Pending approval", icon: <Clock className="h-3 w-3" /> },
    paid:      { c: "bg-green/15 text-green",             label: "Paid",             icon: <Check className="h-3 w-3" /> },
    rejected:  { c: "bg-destructive/15 text-destructive", label: "Rejected",         icon: <XIcon className="h-3 w-3" /> },
    cancelled: { c: "bg-muted text-muted-foreground",     label: "Cancelled",        icon: <XIcon className="h-3 w-3" /> },
  };
  const s = map[status] ?? { c: "bg-muted text-muted-foreground", label: status || "Unknown", icon: <Info className="h-3 w-3" /> };
  return <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${s.c}`}>{s.icon}{s.label}</span>;
}

export const Route = createFileRoute("/u/$id/")({
  staticData: { hideHeaderOnMobile: true },
  loader: async ({ params }) => {
    try {
      const { data } = await apiClient.get(`/profiles/full/${params.id}`);
      return { profile: data?.profile, sp: data?.sp };
    } catch (err) {
      console.error("Profile load error:", err);
      return { profile: null, sp: null };
    }
  },
  head: ({ params, loaderData }) => {
    const name = loaderData?.sp?.business_name || loaderData?.profile?.full_name || "Profile";
    const loc = [loaderData?.sp?.town || loaderData?.profile?.town, loaderData?.sp?.district || loaderData?.profile?.district].filter(Boolean).join(", ");
    const subtitle = loaderData?.sp?.subcategory || loaderData?.sp?.category_slug;
    const title = `${name}${subtitle ? ` ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â ${subtitle}` : ""} | Tuungane`;
    const description = (loaderData?.sp?.bio || loaderData?.profile?.bio || `Connect with ${name}${loc ? ` in ${loc}` : ""} on Tuungane ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â Uganda's trusted services marketplace.`).slice(0, 158);
    const url = `https://tuungane.com/u/${params.id}`;
    const isProvider = !!loaderData?.sp || loaderData?.profile?.is_provider;
    const meta: Array<Record<string, string>> = [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:url", content: url },
      { property: "og:type", content: "profile" },
    ];
    if (loaderData?.profile?.avatar_url) {
      meta.push({ property: "og:image", content: loaderData.profile.avatar_url });
      meta.push({ name: "twitter:image", content: loaderData.profile.avatar_url });
    }
    const scripts: Array<{ type: string; children: string }> = [];
    if (isProvider) {
      scripts.push({
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "LocalBusiness",
          name,
          description,
          url,
          address: loc ? { "@type": "PostalAddress", addressLocality: loaderData?.sp?.town || loaderData?.profile?.town, addressRegion: loaderData?.sp?.district || loaderData?.profile?.district, addressCountry: "UG" } : undefined,
          image: loaderData?.profile?.avatar_url || undefined,
        }),
      });
    }
    return { meta, links: [{ rel: "canonical", href: url }], scripts };
  },
  component: UserProfile,
  errorComponent: ({ error, reset }) => <RouteErrorCard error={error} reset={reset} title="Couldn't load this profile" />,
  notFoundComponent: () => <RouteNotFoundCard title="Profile not found" message="This user profile may have been removed." />,
});

type Tab = "timeline" | "reviews" | "services" | "requests" | "admin" | "credits" | "settings";

const TABS: { id: Tab; label: string; providerOnly?: boolean; ownerOnly?: boolean; adminOnly?: boolean; href?: string }[] = [
  { id: "timeline", label: "Timeline" },
  { id: "services", label: "Services", providerOnly: true },
  { id: "reviews", label: "Reviews", providerOnly: true },
  { id: "requests", label: "My Requests", ownerOnly: true },
  { id: "admin", label: "Admin Console", ownerOnly: true, adminOnly: true, href: "/admin" },
];

type ProfileServiceRow = {
  id: string;
  title: string;
  description: string | null;
  active: boolean;
  is_primary: boolean;
  price_type: PriceType | null;
  price_fixed_ugx: number | null;
  price_min_ugx: number | null;
  price_max_ugx: number | null;
  price_currency: string | null;
  price_note: string | null;
  price_guidance_ugx: number | null;
};

const parseReviewText = (text: string | null) => {
  if (!text) return { text: "", media: [] };
  const mediaRegex = /\[MEDIA\](.*?)\[\/MEDIA\]/g;
  const matches = [...text.matchAll(mediaRegex)];
  let cleanText = text.replace(mediaRegex, "").trim();
  let mediaUrls: string[] = [];
  matches.forEach(match => {
    try {
      const urls = JSON.parse(match[1]);
      if (Array.isArray(urls)) mediaUrls.push(...urls);
    } catch {}
  });
  return { text: cleanText, media: mediaUrls };
};

export default function UserProfile() {
  const { id } = useParams({ from: "/u/$id/" });
  const { user, isModerator, signOut } = useAuth() as any;
  const nav = useNavigate();
  const { requireAuth } = useAuthGate();
  const loaderData = Route.useLoaderData();
  const [profile, setProfile] = useState<{ full_name: string; avatar_url: string | null; bio: string | null; town: string | null; district: string | null; area: string | null; location_visibility: string | null; is_provider: boolean } | null>((loaderData.profile as any) || null);
  const [sp, setSp] = useState<{ business_name: string | null; subcategory: string; bio: string; town: string; district: string; phone: string | null; whatsapp: string | null; email: string | null; verified: string; category_slug: string; years_experience: number; areas_served: string[]; availability: string; cover_url: string | null; header_url: string | null; seeded_by_official: boolean; seeded_status: string | null; price_type: string | null; price_fixed_ugx: number | null; price_min_ugx: number | null; price_max_ugx: number | null; price_currency: string | null; price_note: string | null } | null>((loaderData.sp as any) || null);
  const [posts, setPosts] = useState<PostRow[]>([]);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const queryClient = useQueryClient();
  
  const [followers, setFollowers] = useState(0);
  const [recs, setRecs] = useState<Array<{ id: string; service: string; message: string; rating: number | null; created_at: string; user_id: string; profile?: { full_name: string; avatar_url: string | null } }>>([]);
  const [reviews, setReviews] = useState<Array<{ id: string; rating: number; text: string; created_at: string; user_id: string; profile?: { full_name: string; avatar_url: string | null } }>>([]);
  const [tab, setTab] = useState<Tab>("timeline");
  const [services, setServices] = useState<ProfileServiceRow[]>([]);
  const [jobsDone, setJobsDone] = useState(0);
  const [ownerPublicProfileId, setOwnerPublicProfileId] = useState<string | null>(null);
  const [svcDialog, setSvcDialog] = useState<{ open: boolean; mode: "create" | "edit"; initial?: Partial<ServiceForm> }>({ open: false, mode: "create" });
  const [recOpen, setRecOpen] = useState(false);
  const [revOpen, setRevOpen] = useState(false);
  
  
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [claimOpen, setClaimOpen] = useState(false);
  const [requestOpen, setRequestOpen] = useState(false);
  const [contactModalOpen, setContactModalOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [feedback, setFeedback] = useState<Array<{ id: string; rating: number; review_text: string; service_provided: string; created_at: string; customer_id: string; would_recommend: boolean; profile?: { full_name: string; avatar_url: string | null } }>>([]);
  const [canReview, setCanReview] = useState(false);
  const [identity, setIdentity] = useState<IdentityStatus | null>(null);
  const [calling, setCalling] = useState(false);

  // ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ Owner dashboard state ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬
  type OwnerSection = "main" | "services" | "credits" | "public" | "settings";
  type Pkg = { id: string; name: string; credits: number; amount_ugx: number; active: boolean; sort_order: number };
  type Tx  = { id: string; transaction_type: string; amount: number; reason: string; created_at: string };
  type CreditReq = { id: string; package_id: string | null; package_name: string; credits_requested: number; amount_ugx: number; status: string; admin_note: string | null; created_at: string };
  const { balance } = useCreditWallet();
  const [ownerSection, setOwnerSection] = useState<OwnerSection>("main");
  const [ownerRequests, setOwnerRequests] = useState<any[]>([]);
  const [ownerCounts, setOwnerCounts] = useState({ services: 0, requests: 0, completed: 0, pending: 0 });
  const [ownerReqLoaded, setOwnerReqLoaded] = useState(false);
  const [pkgs, setPkgs] = useState<Pkg[]>([]);
  const [txs, setTxs] = useState<Tx[]>([]);
  const [creditReqs, setCreditReqs] = useState<CreditReq[]>([]);
  const [creditSubmitting, setCreditSubmitting] = useState<string | null>(null);
  const pkgsLoaded = useRef(false);
  const creditsLoaded = useRef<string | null>(null);
  const [ownerFullName, setOwnerFullName] = useState("");
  const [savingOwner, setSavingOwner] = useState(false);
  const [ownerBusy, setOwnerBusy] = useState(false);

  const handleCall = async (e: React.MouseEvent) => {
    e.preventDefault();
    if (!user) {
      requireAuth(undefined, {
        title: "Sign in to call this provider",
        message: "Create a free Tuungane account to view phone numbers and contact providers directly.",
      });
      return;
    }
    setCalling(true);
    try {
      const p = await getRevealablePhone(id);
      if (!p) {
        toast.error("Phone number not available or hidden.");
        return;
      }
      logContactClick({
        customerId: user.id,
        providerId: id,
        serviceId: null,
        source: "provider_profile",
        method: "call",
      }).catch(() => {});
      window.location.href = `tel:${p}`;
    } finally {
      setCalling(false);
    }
  };


  useEffect(() => {
    setProfile((loaderData.profile as any) || null);
    setSp((loaderData.sp as any) || null);
  }, [loaderData]);

  const { data: auxData } = useQuery({
    queryKey: ["providerAux", id, user?.id],
    queryFn: async () => {
      const { data } = await apiClient.get(`/profiles/full/${id}/aux`);
      return data;
    },
    staleTime: 5 * 60 * 1000,
  });

  useEffect(() => {
    if (auxData) {
      if (auxData.contact && loaderData.sp) {
        setSp((prev) => ({ ...(prev || {}), ...auxData.contact } as any));
      }
      setServices(auxData.services);
      setPosts(auxData.posts);
      setFollowers(auxData.followers);
      setRecs(auxData.recs);
      setReviews(auxData.reviews);
      setFeedback(auxData.feedback);
      setCanReview(auxData.canReview);
      setJobsDone(auxData.jobsDone || 0);
      setOwnerPublicProfileId(auxData.ownerPublicProfileId);
    }
  }, [auxData, loaderData.sp]);
  useEffect(() => { fetchIdentityStatus(id).then(setIdentity).catch(() => setIdentity(null)); }, [id]);

  // ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ Owner data loading ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬
  const loadOwnerRequests = async () => {
    if (!user || ownerReqLoaded) return;
    try {
      const [reqsRes, dbsRes] = await Promise.all([
        apiClient.get<{ data: { data: any[] } }>("/requests/me?role=all"),
        apiClient.get<{ data: { data: any[] } }>("/direct-bookings/me")
      ]);
      const listReqs = (reqsRes as any).data?.data?.data ?? (reqsRes as any).data?.data ?? (reqsRes as any).data ?? [];
      const listDbs = (dbsRes as any).data?.data?.data ?? (dbsRes as any).data?.data ?? (dbsRes as any).data ?? [];
      
      const all: any[] = [...(Array.isArray(listReqs) ? listReqs : []), ...(Array.isArray(listDbs) ? listDbs : [])];
      all.sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime());

      setOwnerRequests(all.filter((r: any) => r.customer_id === user.id).slice(0, 5));
      setOwnerCounts({
        services: services.length,
        requests: Array.isArray(listReqs) ? listReqs.filter(r => r.customer_id === user.id).length : 0,
        completed: all.filter((r: any) => r.status === "completed" && (r.provider_id === user.id || r.selected_provider_id === user.id)).length,
        pending: all.filter((r: any) => ["requested","accepted","in_progress"].includes(r.status) && (r.provider_id === user.id || r.selected_provider_id === user.id)).length,
      });
    } catch {}
    setOwnerReqLoaded(true);
  };

  const loadOwnerCredits = async () => {
    if (!user || creditsLoaded.current === user.id) return;
    creditsLoaded.current = user.id;
    try {
      const { data } = await apiClient<{ data: { transactions: Tx[]; requests: CreditReq[] } }>("/credits/personal");
      setTxs((data as any).data?.transactions ?? (data as any).transactions ?? []);
      setCreditReqs((data as any).data?.requests ?? (data as any).requests ?? []);
    } catch {}
  };

  const loadOwnerPackages = async () => {
    if (pkgsLoaded.current) return;
    pkgsLoaded.current = true;
    try {
      const { data } = await apiClient<{ data: Pkg[] }>("/credits/packages");
      setPkgs(data.data ?? []);
    } catch {}
  };

  const saveOwnerProfile = async (patch: any) => {
    setOwnerBusy(true);
    try {
      await apiClient.put("/profiles/me", patch);
      toast.success("Saved");
      setProfile(p => p ? { ...p, ...patch } : p);
    } catch (err: any) { toast.error(err.response?.data?.error || "Failed to save"); }
    finally { setOwnerBusy(false); }
  };

  const requestPurchase = async (pkg: Pkg) => {
    if (!user || creditSubmitting) return;
    const dup = creditReqs.find(r => r.status === "pending" && (r.package_id === pkg.id || r.package_name === pkg.name));
    if (dup) { toast.error("You already have a pending request for this package."); return; }
    setCreditSubmitting(pkg.id);
    try {
      await apiClient.post("/credits/requests", { package_id: pkg.id, package_name: pkg.name, credits: pkg.credits, amount_ugx: pkg.amount_ugx });
      toast.success("Purchase request submitted."); loadOwnerCredits();
    } catch (err: any) { toast.error(err.response?.data?.error || "Failed to submit"); }
    finally { setCreditSubmitting(null); }
  };

  const cancelRequest = async (id: string) => {
    try {
      await apiClient.put(`/credits/requests/${id}/cancel`, {});
      toast.success("Request cancelled");
      loadOwnerCredits();
    } catch (err: any) {
      toast.error(err.response?.data?.error || "Failed to cancel request");
    }
  };




  const uploadAvatar = async (file: File | null) => {
    if (!file || !user) return;
    setUploadingAvatar(true);
    try {
      const url = await uploadMedia(user.id, file, "avatars");
      await apiClient.patch("/profiles/me", { avatar_url: url });
      setProfile((p) => (p ? { ...p, avatar_url: url } : p));
      toast.success("Profile photo updated");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally { setUploadingAvatar(false); }
  };

  const uploadCover = async (file: File | null) => {
    if (!file || !user) return;
    setUploadingCover(true);
    try {
      const url = await uploadMedia(user.id, file, "covers");
      await apiClient.put("/profiles/me/full", { serviceProfilePatch: { cover_url: url } });
      setSp((p) => (p ? { ...p, cover_url: url } : p));
      toast.success("Cover photo updated");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally { setUploadingCover(false); }
  };

  const share = async () => {
    const url = `${window.location.origin}/u/${id}`;
    if (navigator.share) navigator.share({ title: profile?.full_name ?? "Profile", url }).catch(() => {});
    else { navigator.clipboard.writeText(url); toast.success("Profile link copied"); }
  };
  const gate = useContactGate(id);
  const cat = useCategory(sp?.category_slug);

  const isOwn = user?.id === id;
  const isPublicPreview = isOwn && ownerSection === "public";
  const isProvider = !!profile?.is_provider;
  const visibleTabs = TABS.filter((t) => (!t.providerOnly || isProvider) && (!t.ownerOnly || (isOwn && !isPublicPreview)) && (!t.adminOnly || (isModerator && !isPublicPreview)));
  
  // ── UNIFIED RATING ──
  const totalReviews = feedback.length + reviews.length;
  const totalRatingPoints = feedback.reduce((s, r) => s + r.rating, 0) + reviews.reduce((s, r) => s + (r.rating || 0), 0);
  const avgRating = totalReviews > 0 ? totalRatingPoints / totalReviews : 0;
  const portfolioPosts = posts.filter((p) => p.media_urls.length > 0);

  // ── DASHBOARD LOGIC ──
  const fmtUgx = (n: number) => `${n.toLocaleString()} UGX`;
  const pendingPkgIds   = new Set(creditReqs.filter(r => r.status === "pending").map(r => r.package_id).filter(Boolean) as string[]);
  const pendingPkgNames = new Set(creditReqs.filter(r => r.status === "pending").map(r => r.package_name));
  
  if (isOwn && !ownerReqLoaded) {
    loadOwnerRequests();
  }

  if (!profile) return <RouteNotFoundCard title="Profile not found" message="This user profile may have been removed." />;

  if (isOwn && ownerSection !== "public") {
    return (
      <OwnProfileHub
        userId={id}
        name={profile.full_name?.trim() || sp?.business_name || user?.user_metadata?.full_name || ""}
        avatarUrl={profile.avatar_url}
        bio={profile.bio || sp?.bio || null}
        locationLine={[profile.town, profile.district].filter(Boolean).join(", ")}
        isProvider={isProvider}
        verified={sp?.verified === "verified" || sp?.verified === "featured"}
        identityVerified={!!identity?.verified}
        avgRating={avgRating}
        totalReviews={totalReviews}
        balance={balance ?? 0}
        uploadingAvatar={uploadingAvatar}
        onAvatarFile={(f) => {
          if (!user) return;
          setUploadingAvatar(true);
          uploadMedia(user.id, f, "avatars")
            .then((url) => saveOwnerProfile({ avatar_url: url }))
            .catch((err) => toast.error(err.message))
            .finally(() => setUploadingAvatar(false));
        }}
        onPublicPreview={() => { setOwnerSection("public"); window.scrollTo({ top: 0 }); }}
        onSignOut={() => { signOut(); nav({ to: "/" }); }}
      />
    );
  }

  // Everyone else (and the owner's "View public profile" preview) gets the public profile.
    const displayName = profile.full_name?.trim() || sp?.business_name || "Tuungane member";
    const invalidateAux = () => queryClient.invalidateQueries({ queryKey: ["providerAux", id, user?.id] });
    return (
      <>
        <PublicProfileView
          userId={id}
          name={sp?.business_name || displayName}
          avatarUrl={profile.avatar_url}
          coverUrl={sp?.cover_url ?? null}
          headline={[sp?.subcategory ? formatSubcategory(sp.subcategory) : null, cat?.name].filter(Boolean).join(" · ")}
          bio={(sp?.bio || profile.bio || "").trim()}
          location={[profile.area, profile.town, profile.district].filter(Boolean).join(", ")}
          verified={sp?.verified === "verified" || sp?.verified === "featured" || !!identity?.verified}
          featured={sp?.verified === "featured"}
          identityVerified={!!identity?.verified}
          yearsExperience={sp?.years_experience ?? null}
          availability={sp?.availability ?? null}
          followers={followers}
          jobsDone={jobsDone}
          services={services as unknown as PublicService[]}
          posts={posts}
          reviews={reviews}
          feedback={feedback}
          recs={recs}
          whatsapp={sp?.whatsapp ?? null}
          isProvider={isProvider}
          canReview={!isOwn && !!user && canReview}
          calling={calling}
          previewing={isPublicPreview}
          onExitPreview={() => setOwnerSection("main")}
          onCall={handleCall}
          onRequest={() => requireAuth(() => setRequestOpen(true), { title: "Sign in to request this service", message: "Create a free Tuungane account to send a request to this provider.", redirect: `/u/${id}` })}
          onWriteReview={() => setRevOpen(true)}
          onRecommend={() => requireAuth(() => setRecOpen(true), { title: "Sign in to recommend", message: "Create a free Tuungane account to recommend this provider.", redirect: `/u/${id}` })}
        />
        <RecommendDialog open={recOpen} onClose={() => setRecOpen(false)} providerUserId={id} onPosted={invalidateAux} />
        <ReviewDialog open={revOpen} onClose={() => { setRevOpen(false); invalidateAux(); }} providerUserId={id} />
        <RequestServiceDialog open={requestOpen} onClose={() => setRequestOpen(false)} providerId={id} providerName={sp?.business_name || displayName} defaultCategorySlug={sp?.category_slug} defaultSubcategory={sp?.subcategory} onSubmitted={() => { invalidateAux(); gate.refresh(); }} />
      </>
    );
}

function ProfileBoostBadges({ providerId }: { providerId: string }) {
  const { boosts } = useActiveBoosts("provider_profile", providerId);
  return <>{boosts.map((b) => <BoostBadge key={b.id} type={b.boost_type} />)}</>;
}

function TrustBadgeInline({ userId }: { userId: string }) {
  const { level } = useTrustBadge("service_profile", userId);
  if (!level) return null;
  return <TrustBadge level={level} />;
}

function Row({ label, value }: { label: ReactNode; value: ReactNode }) {
  return (
    <div className="flex justify-between gap-3 border-b border-border/50 py-2 last:border-0">
      <dt className="text-muted-foreground flex items-center shrink-0">{label}</dt>
      <dd className="text-right font-medium capitalize text-navy">{value}</dd>
    </div>
  );
}

function ProfileRequestsTab({ userId }: { userId: string }) {
  const { data: requests, refetch } = useQuery({
    queryKey: ["profileRequests", userId],
    queryFn: async () => {
      const { data } = await apiClient<{ data: RequestWithParty[] }>(`/requests/me?role=customer`);
      return data || [];
    },
  });

  const updateStatus = async (id: string, status: any) => {
    try {
      await apiClient(`/requests/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
      import("sonner").then(m => m.toast.success(`Marked ${status.replace("_", " ")}`));
      refetch();
    } catch (err) {
      import("sonner").then(m => m.toast.error(err instanceof Error ? err.message : "Failed"));
    }
  };

  if (!requests) return <div className="p-4 text-center text-sm text-muted-foreground animate-pulse">Loading requests...</div>;
  if (requests.length === 0) return <div className="p-8 text-center text-sm text-muted-foreground bg-card rounded-2xl border border-dashed border-border">You haven't sent any requests yet.</div>;

  return (
    <div className="space-y-3">
      {requests.map(r => (
        <ServiceRequestCard
          key={r.id}
          r={r}
          viewerRole="customer"
          onStatus={(s) => updateStatus(r.id, s)}
          onFeedback={() => {}} 
          onDispute={() => {}}
          onReport={() => {}}
        />
      ))}
    </div>
  );
}