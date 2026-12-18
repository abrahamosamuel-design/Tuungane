import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useState, useRef, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Star, MessageSquare, Clock, ImageIcon, Phone, Coins, Plus, MapPin, Zap, ShieldCheck, Share2, BadgeCheck, Trash2 } from "lucide-react";
import { apiClient } from "@/lib/api";
import { supabase } from "@/integrations/supabase/client";
import { useAuthGate } from "@/components/RequireAuthDialog";
import { PostCard } from "@/components/social/PostCard";
import { AddTimelinePostDialog } from "@/components/AddTimelinePostDialog";
import { useAuth } from "@/hooks/use-auth";
import { useCreditWallet } from "@/hooks/use-credits";
import { DirectBookingDialog } from "@/components/pages/profile/DirectBookingDialog";
import { toast } from "sonner";
import { startDirectConversation } from "@/lib/messaging";
import { Avatar as TgAvatar } from "@/components/tg";
import { ReviewPromptCard } from "@/components/reviews/ReviewPromptCard";
import { logContactClick } from "@/hooks/use-contact-gate";

export const Route = createFileRoute("/service/$id")({
  staticData: { hideHeaderOnMobile: true, hideBottomNavOnMobile: true },
  head: () => ({
    meta: [{ title: "Service Details — Tuungane" }],
  }),
  component: ServiceDetailPage,
});

function WhatsAppIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
    </svg>
  );
}

function getServiceDisplayImage(service: any) {
  if (!service) return "";
  let img = "";
  if (service.media && service.media.length > 0) {
    for (const m of service.media) {
      if (m.kind === 'photo' || (m.url && !m.url.endsWith('.mp4'))) {
        img = m.url;
        break;
      } else if (m.thumbnail_url) {
        img = m.thumbnail_url;
        break;
      }
    }
  }
  if (!img && service.photos && service.photos.length > 0) {
    img = service.photos.find((p: string) => !p.endsWith('.mp4')) || "";
  }
  if (!img && service.profile?.cover_url && !service.profile?.cover_url.endsWith('.mp4')) {
    img = service.profile.cover_url;
  }
  if (!img && service.profile?.avatar_url) {
    img = service.profile.avatar_url;
  }
  if (img && !img.startsWith("http") && typeof window !== "undefined") {
    img = `${window.location.origin}${img}`;
  }
  return img;
}

function ServiceDetailPage() {
  const { id } = Route.useParams();

  // Count one listing view per page visit (best-effort, never blocks the page)
  useEffect(() => {
    if (!id) return;
    const k = `tg_viewed_${id}`;
    try { if (sessionStorage.getItem(k)) return; sessionStorage.setItem(k, "1"); } catch { /* storage may be blocked */ }
    apiClient.post(`/services/${id}/view`, {}).catch(() => {});
  }, [id]);
  const nav = useNavigate();
  const { requireAuth } = useAuthGate();
  const { user } = useAuth();
  const { balance } = useCreditWallet();
  
  const [activeTab, setActiveTab] = useState<"timeline" | "reviews">("timeline");
  // Set when the visitor taps Call / WhatsApp, so the review card shows straight away
  const [contactedNow, setContactedNow] = useState<{ method: "call" | "whatsapp"; at: string } | null>(null);
  const [postDialogOpen, setPostDialogOpen] = useState(false);
  const [bookingOpen, setBookingOpen] = useState(false);
  const [selectedPkgIdx, setSelectedPkgIdx] = useState(0);
  
  const imageSliderRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const interval = setInterval(() => {
      const el = imageSliderRef.current;
      if (!el) return;
      const maxScroll = el.scrollWidth - el.clientWidth;
      if (maxScroll <= 0) return;
      const currentScroll = el.scrollLeft;
      if (currentScroll + 10 >= maxScroll) {
        el.scrollTo({ left: 0, behavior: 'smooth' });
      } else {
        el.scrollTo({ left: currentScroll + el.clientWidth, behavior: 'smooth' });
      }
    }, 4000);
    return () => clearInterval(interval);
  }, []);

  // Fetch service details using React Query for instant local caching
  const { data: service, isLoading: loading, refetch: fetchService } = useQuery({
    queryKey: ['service', id],
    queryFn: async () => {
      const res = await apiClient<{ data: any }>(`/services/detail/${id}`);
      return res.data;
    }
  });

  // Fetch similar services in the background without blocking the UI
  const { data: allServices = [] } = useQuery({
    queryKey: ['services', 'all'],
    queryFn: async () => {
      const searchRes = await apiClient<{ data: any[] }>(`/services/search`);
      return searchRes.data || [];
    },
    staleTime: 1000 * 60 * 5, // 5 minutes
  });

  // Fallback contact resolution: If phone is not returned by the API (e.g. older backend or profile_id is null in DB),
  // directly query public_profiles / service_profiles / profiles from Supabase.
  const providerId = service?.user_profile_id || service?.profile?.owner_id || service?.profile_id;
  const mediaPublicProfileId = service?.media?.find((m: any) => m.public_profile_id)?.public_profile_id;
  const initialPhone = service?.phone || service?.profile?.phone || service?.user_profile?.phone;

  const { data: fallbackContact } = useQuery({
    queryKey: ['serviceFallbackContact', id, providerId, mediaPublicProfileId],
    queryFn: async () => {
      if (!providerId && !mediaPublicProfileId) return null;

      // 1. Try public_profiles by media's public_profile_id if available
      if (mediaPublicProfileId) {
        const { data: pubById } = await supabase
          .from('public_profiles')
          .select('phone, whatsapp')
          .eq('id', mediaPublicProfileId)
          .maybeSingle();
        if (pubById?.phone) {
          return { phone: pubById.phone, whatsapp: pubById.whatsapp || pubById.phone };
        }
      }

      // 2. Try public_profiles by owner_id or id
      if (providerId) {
        const { data: pub } = await supabase
          .from('public_profiles')
          .select('phone, whatsapp')
          .or(`owner_id.eq.${providerId},id.eq.${providerId}`)
          .not('phone', 'is', null)
          .limit(1)
          .maybeSingle();
        if (pub?.phone) {
          return { phone: pub.phone, whatsapp: pub.whatsapp || pub.phone };
        }

        // 3. Try service_profiles
        const { data: sp } = await supabase
          .from('service_profiles')
          .select('phone, whatsapp')
          .eq('user_id', providerId)
          .maybeSingle();
        if (sp?.phone) {
          return { phone: sp.phone, whatsapp: sp.whatsapp || sp.phone };
        }

        // 4. Try profiles table
        const { data: prof } = await supabase
          .from('profiles')
          .select('phone')
          .eq('id', providerId)
          .maybeSingle();
        if (prof?.phone) {
          return { phone: prof.phone, whatsapp: prof.phone };
        }
      }

      return null;
    },
    enabled: Boolean(!initialPhone && (providerId || mediaPublicProfileId)),
    staleTime: 1000 * 60 * 10,
  });

  useEffect(() => {
    if (service?.title) {
      document.title = `${service.title} — Tuungane`;
      
      const updateMeta = (property: string, content: string) => {
        if (!content) return;
        let el = document.querySelector(`meta[property="${property}"]`);
        if (!el) {
          el = document.createElement("meta");
          el.setAttribute("property", property);
          document.head.appendChild(el);
        }
        el.setAttribute("content", content);
      };

      const img = getServiceDisplayImage(service);
      updateMeta("og:title", `${service.title} on Tuungane`);
      updateMeta("og:description", service.description || `Verified service on Tuungane.`);
      if (img) {
        updateMeta("og:image", img);
      }
      if (typeof window !== "undefined") {
        updateMeta("og:url", window.location.href);
      }
    }
  }, [service]);

  const isOwner = user?.id && service && (user.id === service.user_profile_id || user.id === service.profile?.owner_id);

  if (loading && !service) {
    return <div className="p-8 text-center text-sm text-muted-foreground">Loading service...</div>;
  }

  if (!service) {
    return (
      <div className="p-8 text-center">
        <p className="text-sm text-muted-foreground">Service not found.</p>
        <button onClick={() => window.history.back()} className="mt-4 text-orange">Go Back</button>
      </div>
    );
  }

  // Gather all available images and deduplicate
  let images: string[] = [];
  if (service.media && service.media.length > 0) {
    for (const m of service.media) {
      if (m.kind === 'photo' || (m.url && !m.url.endsWith('.mp4'))) {
        images.push(m.url);
      } else if (m.thumbnail_url) {
        images.push(m.thumbnail_url);
      }
    }
  }
  if (service.photos && service.photos.length > 0) {
    images.push(...service.photos.filter((p: string) => !p.endsWith('.mp4')));
  }
  if (images.length === 0) {
    if (service.profile?.cover_url && !service.profile?.cover_url.endsWith('.mp4')) {
      images.push(service.profile.cover_url);
    }
    if (service.profile?.avatar_url && images.length === 0) {
      images.push(service.profile.avatar_url);
    }
  }
  images = Array.from(new Set(images.filter(Boolean)));

  let servicePackages: { details: string; price: number }[] = [];
  if (Array.isArray(service.packages) && service.packages.length > 0) {
    servicePackages = service.packages;
  } else if (typeof service.price_note === "string" && service.price_note.trim().startsWith("[")) {
    try {
      const parsed = JSON.parse(service.price_note);
      if (Array.isArray(parsed)) {
        servicePackages = parsed.filter((p: any) => p && (p.details || p.price));
      }
    } catch {
      // Ignore JSON parse error
    }
  }

  const isJsonPriceNote =
    typeof service.price_note === "string" && service.price_note.trim().startsWith("[");
  const plainPriceNote = isJsonPriceNote ? null : service.price_note;
  const activePkg = servicePackages[selectedPkgIdx] || servicePackages[0] || null;

  let priceDisplay = "Price varies";
  if (activePkg && activePkg.price > 0) {
    priceDisplay = `UGX ${Number(activePkg.price).toLocaleString()}`;
  } else if (service.price_fixed_ugx) {
    priceDisplay = `UGX ${service.price_fixed_ugx.toLocaleString()}`;
    if (plainPriceNote) priceDisplay += ` / ${plainPriceNote}`;
  } else if (service.price_min_ugx) {
    priceDisplay = `From UGX ${service.price_min_ugx.toLocaleString()}`;
    if (plainPriceNote) priceDisplay += ` / ${plainPriceNote}`;
  } else if (plainPriceNote) {
    priceDisplay = plainPriceNote;
  }

  const rawPhone =
    service.phone ||
    service.profile?.phone ||
    service.user_profile?.phone ||
    fallbackContact?.phone ||
    "";

  const rawWhatsapp =
    service.whatsapp ||
    service.profile?.whatsapp ||
    fallbackContact?.whatsapp ||
    rawPhone;

  const getCleanWhatsappNumber = (phoneStr: string) => {
    let cleaned = phoneStr.replace(/\D/g, "");
    if (cleaned.startsWith("0")) {
      cleaned = "256" + cleaned.slice(1);
    } else if (!cleaned.startsWith("256") && cleaned.length === 9) {
      cleaned = "256" + cleaned;
    }
    return cleaned;
  };

  const serviceUrl =
    typeof window !== "undefined"
      ? window.location.href
      : `https://tuungane.com/service/${id}`;

  const displayImage = images[0]
    ? images[0].startsWith("http")
      ? images[0]
      : `${typeof window !== "undefined" ? window.location.origin : "https://tuungane.com"}${images[0]}`
    : "";

  const whatsappMessage = [
    `Hello! I found your service on Tuungane.`,
    ``,
    `*Service Requested:* ${service.title}`,
    activePkg?.details ? `*Selected Package:* ${activePkg.details}` : null,
    priceDisplay && priceDisplay !== "Price varies" ? `*Price:* ${priceDisplay}` : null,
    service.town || service.district ? `*Location:* ${[service.town, service.district].filter(Boolean).join(", ")}` : null,
    ``,
    `*Service Link:*`,
    serviceUrl,
    displayImage ? `\n*Service Photo:*\n${displayImage}` : null,
  ]
    .filter(Boolean)
    .join("\n");

  const whatsappNumber = getCleanWhatsappNumber(rawWhatsapp);
  const whatsappUrl = whatsappNumber
    ? `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(whatsappMessage)}`
    : "";
  
  const handleOrder = () => {
    requireAuth(
      () => setBookingOpen(true),
      { title: "Sign in to Order", message: "Create an account to order this service.", redirect: `/service/${id}` }
    );
  };

  const handleDeleteService = async () => {
    if (!confirm("Are you sure you want to delete this service? This action cannot be undone.")) return;
    try {
      await apiClient.delete(`/services/${id}`);
      toast.success("Service deleted successfully");
      nav({ to: `/u/$id`, params: { id: user?.id || "" } as any });
    } catch (err: any) {
      toast.error(err.message || "Failed to delete service");
    }
  };

  const providerUserId = service.user_profile_id || service.profile?.owner_id || service.profile?.id;
  const providerName = service.profile?.name || "Provider";
  const isVerifiedProvider = service.profile?.verified === "verified" || service.profile?.verified === "featured" || service.verified === "verified";
  const locationLine = [service.town || service.profile?.town, service.district || service.profile?.district].filter(Boolean).join(", ");
  const reviewCount = service.reviewCount || service.reviews?.length || 0;
  const ratingLabel = service.rating > 0 ? `★ ${Number(service.rating).toFixed(1)}` : "New";
  const similar = (allServices as any[])
    .filter((s) => s.category_slug === service.category_slug && s.user_id !== providerUserId)
    .slice(0, 6);

  const share = () => {
    if (typeof navigator !== "undefined" && (navigator as any).share) {
      (navigator as any).share({ title: service.title, text: `Check out ${service.title} on Tuungane`, url: serviceUrl }).catch(() => {});
    } else if (typeof navigator !== "undefined") {
      navigator.clipboard.writeText(serviceUrl);
      toast.success("Link copied");
    }
  };

  const openMessage = () => {
    requireAuth(
      async () => {
        if (!providerUserId) return toast.error("Messaging isn’t available for this provider yet.");
        if (user?.id && user.id === providerUserId) return toast.error("This is your own service.");
        try {
          const convId = await startDirectConversation(providerUserId);
          nav({ to: "/messages/$id", params: { id: convId } });
        } catch (err: any) {
          toast.error(err?.message || "Couldn’t open the conversation");
        }
      },
      { title: "Sign in to message", message: "Create an account to message this provider.", redirect: `/service/${id}` },
    );
  };

  const reviewProviderId: string | null = service.user_profile_id || service.profile?.owner_id || null;
  const providerDisplayName: string = service.profile?.name || service.user_profile?.full_name || service.business_name || "this provider";
  const onContact = (method: "call" | "whatsapp") => {
    setContactedNow({ method, at: new Date().toISOString() });
    if (user && reviewProviderId && user.id !== reviewProviderId) {
      void logContactClick({
        customerId: user.id,
        providerId: reviewProviderId,
        serviceId: service.profile_id || service.user_profile_id ? service.id : null,
        source: "service_listing",
        method,
      });
    }
  };
  const reviewCard = (
    <ReviewPromptCard serviceId={id} providerUserId={reviewProviderId} providerName={providerDisplayName} contactedNow={contactedNow} />
  );

  const callBtn = rawPhone ? (
    <a href={`tel:${rawPhone}`} onClick={() => onContact("call")} className="tg-btn flex-1 px-3">
      <Phone className="h-5 w-5" />
      Call
    </a>
  ) : (
    <button type="button" onClick={() => toast.error("This provider hasn’t shared a phone number. Send them a message instead.")} className="tg-btn flex-1 px-3 opacity-45">
      <Phone className="h-5 w-5" />
      Call
    </button>
  );
  const waBtn = whatsappUrl ? (
    <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" onClick={() => onContact("whatsapp")} className="tg-btn flex-1 bg-green px-3">
      <WhatsAppIcon className="h-5 w-5" />
      WhatsApp
    </a>
  ) : (
    <button type="button" onClick={() => toast.error("WhatsApp isn’t available for this provider.")} className="tg-btn flex-1 bg-green px-3 opacity-45">
      <WhatsAppIcon className="h-5 w-5" />
      WhatsApp
    </button>
  );
  const msgBtn = (
    <button type="button" onClick={openMessage} aria-label="Message" className="tg-btn-2 w-[50px] shrink-0 px-0">
      <MessageSquare className="h-[22px] w-[22px]" />
    </button>
  );
  const ownerBar = (
    <>
      <button type="button" onClick={handleDeleteService} aria-label="Delete service" className="tg-btn-2 w-[50px] shrink-0 px-0 text-[#B42318]">
        <Trash2 className="h-5 w-5" />
      </button>
      <button type="button" onClick={() => nav({ to: `/profiles/new`, search: { edit: service.id } as any })} className="tg-btn-2 flex-1">
        Edit
      </button>
      <button type="button" onClick={() => nav({ to: `/me/services` as any })} className="tg-btn flex-[1.3]">
        <Zap className="h-[18px] w-[18px]" />
        Promote
        <span className="flex items-center gap-1 rounded-full bg-white/20 px-2 py-0.5 text-[12px]">
          <Coins className="h-3.5 w-3.5" />
          {balance?.toLocaleString() || 0}
        </span>
      </button>
    </>
  );

  const packagesBlock = servicePackages.length > 0 && (
    <div>
      <h2 className="mb-2.5 text-[17px] font-semibold text-navy md:text-[20px] md:font-bold">Packages</h2>
      <div className="grid gap-2.5 md:grid-cols-[repeat(auto-fill,minmax(200px,1fr))] md:gap-3">
        {servicePackages.map((pkg, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => setSelectedPkgIdx(idx)}
            aria-pressed={idx === selectedPkgIdx}
            className={`tg-card p-4 text-left transition-shadow ${idx === selectedPkgIdx ? "shadow-[inset_0_0_0_2px_#E8590C]" : ""}`}
          >
            <div className="text-[12px] font-bold uppercase tracking-[0.04em] text-orange-ink">Package {idx + 1}</div>
            <div className="mt-1 whitespace-pre-wrap text-[15px] font-medium text-[#1C1C1E]">{pkg.details}</div>
            <div className="mt-1.5 text-[18px] font-bold text-navy">{pkg.price > 0 ? `UGX ${Number(pkg.price).toLocaleString()}` : "Contact for price"}</div>
          </button>
        ))}
      </div>
    </div>
  );

  const reviewsBlock = (
    <div className="space-y-3">
      {service.reviews?.length > 0 ? (
        <>
          {service.reviews.map((r: any, idx: number) => {
            let displayText = r.text || "";
            let mediaUrls: string[] = Array.isArray(r.media_urls) ? r.media_urls : [];
            const mediaMatch = displayText.match(/\[MEDIA\](.*?)\[\/MEDIA\]/);
            if (mediaMatch) {
              try {
                mediaUrls = JSON.parse(mediaMatch[1]);
                displayText = displayText.replace(mediaMatch[0], "").trim();
              } catch {
                /* ignore */
              }
            }
            return (
              <div key={idx} className="tg-card p-4">
                <div className="flex items-center gap-2.5">
                  <TgAvatar name={r.user?.full_name} src={r.user?.avatar_url} size={36} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-[15px] font-semibold">
                      {r.user?.full_name || "Tuungane member"}
                      {r.hired === "yes" ? <span className="rounded-full bg-green-soft px-2 py-0.5 text-[11px] font-bold text-[#166534]">Hired</span> : null}
                    </div>
                    <div className="text-[12px] text-muted-foreground">
                      <span className="tracking-[1px] text-orange">{"★★★★★".slice(0, r.rating || 0)}</span> · {new Date(r.created_at).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}
                    </div>
                  </div>
                </div>
                {Array.isArray(r.tags) && r.tags.length > 0 ? (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {r.tags.map((t: string) => <span key={t} className="rounded-full bg-[#F2F2F7] px-2.5 py-1 text-[12px] font-semibold text-[#3A3F47]">{t}</span>)}
                  </div>
                ) : null}
                {displayText ? <p className="mt-2.5 text-[15px] leading-relaxed text-[#3A3F47]">{displayText}</p> : null}
                {mediaUrls.length > 0 ? (
                  <div className="mt-3 flex gap-2 overflow-x-auto">
                    {mediaUrls.map((url, i) => (
                      <img key={i} src={url} alt="Review photo" className="h-20 w-20 shrink-0 rounded-lg object-cover" />
                    ))}
                  </div>
                ) : null}
              </div>
            );
          })}
        </>
      ) : (
        <p className="py-6 text-center text-[14px] text-muted-foreground">No reviews yet.</p>
      )}
    </div>
  );

  const timelineBlock = (
    <div className="space-y-4">
      {service.timeline_posts?.length > 0 ? (
        <>
          {service.timeline_posts.map((post: any) => (
            <PostCard key={post.id} post={post} autoExpandComments />
          ))}
        </>
      ) : (
        <p className="py-6 text-center text-[14px] text-muted-foreground">No updates posted yet.</p>
      )}
    </div>
  );

  const tabs = (
    <div className="flex items-center justify-between gap-2">
      <div className="flex gap-2">
        <button type="button" className="tg-chip" data-active={activeTab === "reviews"} onClick={() => setActiveTab("reviews")}>
          Reviews ({reviewCount})
        </button>
        <button type="button" className="tg-chip" data-active={activeTab === "timeline"} onClick={() => setActiveTab("timeline")}>
          Photos &amp; updates
        </button>
      </div>
      {isOwner ? (
        <button type="button" onClick={() => setPostDialogOpen(true)} className="tg-btn h-9 rounded-full px-3.5 text-[14px]">
          <Plus className="h-4 w-4" /> Post update
        </button>
      ) : null}
    </div>
  );

  const providerCard = (
    <Link to={`/u/${providerUserId}` as any} className="tg-card tg-row px-3.5 py-3">
      <TgAvatar name={providerName} src={service.profile?.avatar_url} size={44} />
      <div className="min-w-0 flex-1">
        <div className="text-[12px] text-muted-foreground">Offered by</div>
        <div className="flex items-center gap-1 truncate text-[16px] font-semibold">
          {providerName}
          {isVerifiedProvider ? <BadgeCheck className="h-4 w-4 shrink-0 text-green" /> : null}
        </div>
        {locationLine ? <div className="truncate text-[13px] text-muted-foreground">{locationLine}</div> : null}
      </div>
      <span className="flex h-8 items-center rounded-full bg-[rgba(194,65,12,0.1)] px-3.5 text-[14px] font-semibold text-orange-ink">View</span>
    </Link>
  );

  return (
    <>
      {/* ---------------- MOBILE ---------------- */}
      <div className="relative min-h-screen bg-background lg:hidden">
        <div className="relative h-[320px] w-full bg-[#E9E9EE]">
          {images.length > 1 ? (
            <div ref={imageSliderRef} className="scrollbar-none flex h-full w-full snap-x snap-mandatory overflow-x-auto">
              {images.map((img, idx) => (
                <img key={idx} src={img} alt={`${service.title} photo ${idx + 1}`} className="h-full w-full shrink-0 snap-center object-cover" />
              ))}
            </div>
          ) : images[0] ? (
            <img src={images[0]} alt={service.title} className="h-full w-full object-cover" />
          ) : null}
          <div className="absolute inset-x-4 top-4 flex justify-between">
            <button type="button" onClick={() => window.history.back()} aria-label="Back" className="tg-glass-light flex h-10 w-10 items-center justify-center rounded-full text-navy">
              <ArrowLeft className="h-5 w-5" />
            </button>
            <button type="button" onClick={share} aria-label="Share" className="tg-glass-light flex h-10 w-10 items-center justify-center rounded-full text-navy">
              <Share2 className="h-[19px] w-[19px]" />
            </button>
          </div>
          {images.length > 1 ? (
            <span className="absolute bottom-10 right-4 rounded-xl bg-black/45 px-2.5 py-1 text-[12px] font-semibold text-white backdrop-blur-md">
              {images.length} photos
            </span>
          ) : null}
        </div>

        <div className="relative -mt-[30px] flex flex-col gap-3.5 rounded-t-3xl bg-background px-4 pb-6 pt-5">
          <div>
            <div className="mb-2 flex flex-wrap gap-1.5">
              {isVerifiedProvider ? (
                <span className="tg-pill bg-green-soft text-[#166534]"><BadgeCheck className="h-3.5 w-3.5" />Verified provider</span>
              ) : null}
              {locationLine ? (
                <span className="tg-pill bg-orange-soft text-[#9A3412]"><MapPin className="h-3.5 w-3.5" />{locationLine}</span>
              ) : null}
            </div>
            <h1 className="text-[26px] font-bold leading-[1.15] tracking-[-0.02em] text-navy">{service.title}</h1>
          </div>

          <div className="tg-card grid grid-cols-2 py-3 text-center">
            <div>
              <div className="text-[17px] font-bold text-navy">{ratingLabel}</div>
              <div className="tg-sub">{reviewCount} {reviewCount === 1 ? "review" : "reviews"}</div>
            </div>
            <div className="border-l-[0.5px] border-[rgba(60,60,67,0.16)]">
              <div className="text-[17px] font-bold text-navy">{servicePackages.length || 1}</div>
              <div className="tg-sub">{servicePackages.length > 1 ? "Packages" : "Package"}</div>
            </div>
          </div>

          {providerCard}

          <div className="tg-card p-3.5">
            <div className="text-[12px] font-semibold uppercase tracking-[0.04em] text-muted-foreground">Pricing</div>
            <div className="text-[22px] font-bold tracking-[-0.01em] text-navy">{priceDisplay}</div>
            <div className="mt-2 flex items-center gap-1.5 text-[13px] text-[#166534]">
              <ShieldCheck className="h-4 w-4" />
              You won’t be charged yet
            </div>
          </div>

          <div>
            <h2 className="mb-1.5 text-[17px] font-semibold text-navy">Description</h2>
            <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-[#3A3F47]">{service.description || "No description provided."}</p>
          </div>

          {reviewCard}

          {packagesBlock}

          <div className="space-y-3 pt-2">
            {tabs}
            {activeTab === "reviews" ? reviewsBlock : timelineBlock}
          </div>

          {similar.length > 0 ? (
            <div className="pt-4">
              <h2 className="tg-h2 mb-3 text-[20px]">Similar services</h2>
              <div className="scrollbar-none -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2">
                {similar.map((s, idx) => {
                  const name = s.business_name || s.profile?.full_name || s.profile?.name || "Provider";
                  const cover = s.cover_url || (s.media_urls && s.media_urls[0]) || s.profile?.avatar_url;
                  return (
                    <Link key={idx} to="/service/$id" params={{ id: s.service_id || s.user_id || s.id }} className="w-[170px] shrink-0 snap-start overflow-hidden rounded-2xl bg-white">
                      {cover ? <img src={cover} alt="" className="h-[110px] w-full object-cover" /> : <div className="h-[110px] bg-[#E9E9EE]" />}
                      <div className="p-3">
                        <div className="truncate text-[14px] font-semibold">{name}</div>
                        <div className="truncate text-[12px] text-muted-foreground">{s.subcategory || s.category_slug}</div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>
          ) : null}
          <div className="h-[84px]" />
        </div>

        <div className="tg-glass fixed inset-x-0 bottom-0 z-40 border-t-[0.5px] border-[rgba(60,60,67,0.2)] px-4 pb-[calc(16px+env(safe-area-inset-bottom))] pt-3">
          <div className="mx-auto flex max-w-[640px] gap-2">{isOwner ? ownerBar : <>{callBtn}{waBtn}{msgBtn}</>}</div>
        </div>
      </div>

      {/* ---------------- DESKTOP ---------------- */}
      <main className="mx-auto hidden w-full max-w-[1200px] px-6 pb-16 pt-6 lg:block">
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[14px] text-muted-foreground">
          <Link to="/services" className="text-orange-ink">Services</Link>
          {service.category_slug ? (
            <>
              ›<Link to="/categories/$slug" params={{ slug: service.category_slug }} className="text-orange-ink">{service.category_slug.replace(/-/g, " ")}</Link>
            </>
          ) : null}
          ›<span className="truncate">{service.title}</span>
        </nav>

        <div className="mt-4 grid h-[368px] grid-cols-4 grid-rows-2 gap-2 overflow-hidden rounded-[22px] bg-[#E9E9EE]">
          {images.slice(0, 5).map((img, idx) => (
            <img key={idx} src={img} alt="" className={`h-full w-full object-cover ${idx === 0 ? "col-span-2 row-span-2" : ""}`} />
          ))}
        </div>

        <div className="mt-8 flex flex-wrap items-start gap-10">
          <section className="flex min-w-0 flex-[999_1_520px] flex-col gap-6">
            <div>
              <div className="mb-2.5 flex flex-wrap gap-2">
                {isVerifiedProvider ? <span className="tg-pill bg-green-soft text-[#166534]"><BadgeCheck className="h-3.5 w-3.5" />Verified provider</span> : null}
              </div>
              <h1 className="text-[40px] font-bold leading-[1.08] tracking-[-0.028em] text-navy">{service.title}</h1>
              <div className="mt-2.5 flex flex-wrap gap-4 text-[15px] text-[#3A3F47]">
                <span>{ratingLabel} ({reviewCount} reviews)</span>
                {locationLine ? <span className="flex items-center gap-1"><MapPin className="h-4 w-4" />{locationLine}</span> : null}
              </div>
            </div>
            <div>
              <h2 className="tg-h2 text-[20px]">Description</h2>
              <p className="mt-2 max-w-[64ch] whitespace-pre-wrap text-[16px] leading-relaxed text-[#3A3F47]">{service.description || "No description provided."}</p>
            </div>
            <div className="max-w-[520px]">{reviewCard}</div>
            {packagesBlock}
            <div className="space-y-3">
              {tabs}
              {activeTab === "reviews" ? reviewsBlock : timelineBlock}
            </div>
          </section>

          <aside className="flex max-w-[380px] flex-[1_1_320px] flex-col gap-3">
            <div className="tg-card flex flex-col gap-3.5 p-5 shadow-[0_12px_32px_rgba(11,31,58,0.1)]">
              <div>
                <div className="text-[12px] font-bold uppercase tracking-[0.04em] text-muted-foreground">{activePkg ? activePkg.details?.split("\n")[0] || "Price" : "Price"}</div>
                <div className="text-[28px] font-bold tracking-[-0.02em] text-navy">{priceDisplay}</div>
              </div>
              {isOwner ? (
                <div className="flex gap-2">{ownerBar}</div>
              ) : (
                <>
                  <div className="flex gap-2">{callBtn}{waBtn}</div>
                  <button type="button" onClick={openMessage} className="tg-btn-2 w-full">
                    <MessageSquare className="h-[18px] w-[18px]" /> Message
                  </button>
                  <button type="button" onClick={handleOrder} className="tg-btn-2 h-11 w-full text-[15px]">
                    Request a booking
                  </button>
                </>
              )}
              <div className="flex items-center justify-center gap-1.5 text-[13px] text-[#166534]">
                <ShieldCheck className="h-4 w-4" />
                You won’t be charged yet
              </div>
            </div>
            {providerCard}
            <button type="button" onClick={share} className="tg-btn-2 h-11 w-full text-[15px]">
              <Share2 className="h-4 w-4" /> Share this service
            </button>
            <div className="flex gap-2.5 rounded-2xl bg-[#FFF8F1] px-4 py-3.5 text-[13px] leading-relaxed text-[#7C2D12]">
              <ShieldCheck className="h-[18px] w-[18px] shrink-0" />
              <span>Stay safe: meet in public for first jobs, keep payments inside Tuungane, and report anything suspicious.</span>
            </div>
          </aside>
        </div>
      </main>

      {/* MODALS */}
      <AddTimelinePostDialog
        open={postDialogOpen}
        onClose={() => setPostDialogOpen(false)}
        jobTitle={service?.title || "this service"}
        requestId=""
        serviceId={service?.id}
        onPosted={() => {
          fetchService();
        }}
      />
      <DirectBookingDialog
        open={bookingOpen}
        onOpenChange={setBookingOpen}
        providerId={service?.user_profile_id || service?.profile?.owner_id}
        service={service}
      />
    </>
  );
}
