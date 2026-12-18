import { useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Pencil, Phone, Star } from "lucide-react";
import { apiClient } from "@/lib/api";
import { useAuth } from "@/hooks/use-auth";
import { useAuthGate } from "@/components/RequireAuthDialog";

export type ReviewStatus = {
  contacted: { method: "call" | "whatsapp"; at: string } | null;
  review: { id: string; rating: number; text: string; hired: "yes" | "not_yet" | "no" | null; tags: string[]; media_urls: string[]; created_at: string } | null;
};
export const reviewStatusKey = (uid?: string, provider?: string) => ["review-status", uid, provider] as const;

export function useReviewStatus(providerUserId?: string | null) {
  const { user } = useAuth();
  return useQuery({
    queryKey: reviewStatusKey(user?.id, providerUserId ?? undefined),
    queryFn: async () => (await apiClient<{ data: ReviewStatus }>(`/service-reviews/status?provider=${providerUserId}`)).data,
    enabled: !!user && !!providerUserId && user.id !== providerUserId,
    staleTime: 30_000,
  });
}

const when = (iso: string) => {
  const d = new Date(iso);
  const today = new Date();
  const time = d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  if (d.toDateString() === today.toDateString()) return `Today, ${time}`;
  const y = new Date(today.getTime() - 864e5);
  if (d.toDateString() === y.toDateString()) return `Yesterday, ${time}`;
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
};

function WhatsAppGlyph({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden>
      <path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.1-1.2l-.4-.3z" />
    </svg>
  );
}

/**
 * Shown under the description once the customer has tapped Call or WhatsApp
 * (this visit, or earlier — from their contact history). Leads to the review screen.
 */
export function ReviewPromptCard({
  serviceId,
  providerUserId,
  providerName,
  contactedNow,
}: {
  serviceId: string;
  providerUserId: string | null | undefined;
  providerName: string;
  contactedNow: { method: "call" | "whatsapp"; at: string } | null;
}) {
  const { user } = useAuth();
  const { requireAuth } = useAuthGate();
  const navigate = useNavigate();
  const { data: status } = useReviewStatus(providerUserId);

  const contact = contactedNow ?? status?.contacted ?? null;
  const review = status?.review ?? null;
  if (!providerUserId || user?.id === providerUserId) return null;
  if (!contact && !review) return null;

  const open = (rating?: number) => {
    const go = () => navigate({ to: "/service/$id/review", params: { id: serviceId }, search: (rating ? { rating } : {}) as never });
    if (user) go();
    else requireAuth(go, { title: "Sign in to write a review", message: "Create a free Tuungane account to review this service.", redirect: `/service/${serviceId}/review${rating ? `?rating=${rating}` : ""}` });
  };

  const isWa = contact?.method === "whatsapp";
  return (
    <section aria-label="Review this service" className="tg-card bg-[#FFFBF8] p-3.5 shadow-[inset_0_0_0_1px_rgba(194,65,12,0.22)]">
      {contact ? (
        <div className="flex items-center gap-2.5">
          <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-white ${isWa ? "bg-[#128C4B]" : "bg-[#15803D]"}`}>
            {isWa ? <WhatsAppGlyph className="h-[18px] w-[18px]" /> : <Phone className="h-[18px] w-[18px]" />}
          </span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[15px] font-semibold">{isWa ? `You messaged ${providerName} on WhatsApp` : `You called ${providerName}`}</div>
            <div className="text-[13px] text-muted-foreground">{when(contact.at)}</div>
          </div>
        </div>
      ) : null}

      {review ? (
        <>
          <div className="mt-3 text-[17px] font-bold text-navy">Your review</div>
          <div className="mt-1 flex items-center gap-1" aria-label={`${review.rating} out of 5 stars`}>
            {[1, 2, 3, 4, 5].map((n) => <Star key={n} className={`h-5 w-5 ${n <= review.rating ? "fill-[#F59E0B] text-[#F59E0B]" : "text-[#C7C7CC]"}`} />)}
          </div>
          {review.text ? <p className="mt-1.5 line-clamp-2 text-[14px] text-[#3A3F47]">{review.text}</p> : null}
          <button type="button" onClick={() => open()} className="tg-btn-2 mt-3 h-11 w-full text-[15px]"><Pencil className="h-4 w-4" />Edit your review</button>
        </>
      ) : (
        <>
          <div className="mt-3 text-[17px] font-bold text-navy">How did it go?</div>
          <div role="group" aria-label="Rate this service" className="mt-1.5 flex gap-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" onClick={() => open(n)} aria-label={`${n} star${n > 1 ? "s" : ""}`} className="p-0.5 text-[#C7C7CC] transition-colors hover:text-[#F59E0B]">
                <Star className="h-[30px] w-[30px]" strokeWidth={1.6} />
              </button>
            ))}
          </div>
          <button type="button" onClick={() => open()} className="tg-btn mt-3 h-[46px] w-full text-[16px]"><Pencil className="h-[18px] w-[18px]" />Write a review</button>
          <div className="mt-2 text-center text-[13px] text-muted-foreground">Not served yet? You can review any time from this page.</div>
        </>
      )}
    </section>
  );
}
