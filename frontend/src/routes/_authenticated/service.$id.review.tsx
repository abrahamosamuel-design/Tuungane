import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Check, ImageIcon, Loader2, Plus, Star, X } from "lucide-react";
import { toast } from "sonner";
import { apiClient } from "@/lib/api";
import { uploadMedia } from "@/lib/upload";
import { useAuth } from "@/hooks/use-auth";
import { BackBar, BottomBar, EmptyCard, SkeletonBlock } from "@/components/tg";
import { reviewStatusKey, useReviewStatus } from "@/components/reviews/ReviewPromptCard";

export const Route = createFileRoute("/_authenticated/service/$id/review")({
  validateSearch: (s: Record<string, unknown>): { rating?: number } => {
    const n = Number(s.rating);
    return n >= 1 && n <= 5 ? { rating: Math.round(n) } : {};
  },
  staticData: { hideHeaderOnMobile: true, hideBottomNavOnMobile: true },
  head: () => ({ meta: [{ title: "Write a review — Tuungane" }] }),
  component: WriteReviewPage,
});

const TAGS = ["On time", "Quality work", "Fair price", "Friendly", "Clean & tidy", "Easy to reach"];
const WORDS = ["", "Poor", "Fair", "Good", "Very good", "Excellent"];
const MAX = 500;

function WriteReviewPage() {
  const { id } = Route.useParams();
  const { rating: preRating } = Route.useSearch();
  const { user } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);

  const { data: service, isLoading } = useQuery({
    queryKey: ["service", id],
    queryFn: async () => (await apiClient<{ data: any }>(`/services/detail/${id}`)).data,
  });
  const providerUserId: string | undefined = service?.user_profile_id || service?.profile?.owner_id || undefined;
  const providerName: string = service?.profile?.name || service?.user_profile?.full_name || "the provider";
  const { data: status } = useReviewStatus(providerUserId);

  const [rating, setRating] = useState(preRating ?? 0);
  const [hired, setHired] = useState<"yes" | "not_yet" | "no" | null>(null);
  const [tags, setTags] = useState<string[]>([]);
  const [text, setText] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);

  // Editing an earlier review: start from what they wrote
  useEffect(() => {
    if (loaded || status === undefined) return;
    if (status?.review) {
      const r = status.review;
      if (!preRating) setRating(r.rating);
      setHired(r.hired);
      setTags(r.tags || []);
      setText(r.text || "");
      setPhotos(r.media_urls || []);
    }
    setLoaded(true);
  }, [status, loaded, preRating]);

  const addPhoto = async (file?: File | null) => {
    if (!file || !user) return;
    if (!file.type.startsWith("image/")) { toast.error("Choose a photo"); return; }
    setUploading(true);
    try {
      const url = await uploadMedia(user.id, file, "reviews");
      setPhotos((p) => [...p, url].slice(0, 4));
    } catch {
      toast.error("Couldn’t upload that photo");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const submit = async () => {
    if (!rating || busy || !providerUserId) return;
    setBusy(true);
    try {
      await apiClient.post("/service-reviews", {
        provider_user_id: providerUserId, public_profile_id: service?.profile_id || null, service_id: service?.id || null,
        rating, text: text.trim(), hired, tags, media_urls: photos,
      });
      qc.invalidateQueries({ queryKey: ["service", id] });
      qc.invalidateQueries({ queryKey: reviewStatusKey(user?.id, providerUserId) });
      toast.success(status?.review ? "Your review was updated" : "Thanks — your review is posted");
      navigate({ to: "/service/$id", params: { id } });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn’t post your review");
    } finally {
      setBusy(false);
    }
  };

  if (isLoading) return <div className="mx-auto max-w-2xl p-4"><SkeletonBlock className="h-[420px]" /></div>;
  if (!service) return <div className="mx-auto max-w-2xl p-4"><EmptyCard title="Service not found" action={<Link to="/services" className="tg-btn h-10 px-4 text-[15px]">Browse services</Link>} /></div>;
  if (user?.id === providerUserId) {
    return <div className="mx-auto max-w-2xl p-4"><EmptyCard title="You can’t review your own service" action={<Link to="/service/$id" params={{ id }} className="tg-btn h-10 px-4 text-[15px]">Back to the service</Link>} /></div>;
  }

  const cover: string | undefined = service.photos?.[0] || service.cover_url || service.media_urls?.[0];
  const contactLine = status?.contacted ? (status.contacted.method === "whatsapp" ? "you messaged on WhatsApp" : "you called") : null;
  const seg = (v: "yes" | "not_yet" | "no", label: string) => (
    <button type="button" aria-pressed={hired === v} onClick={() => setHired(hired === v ? null : v)}
      className={`h-10 flex-1 rounded-[10px] text-[14px] font-semibold ${hired === v ? "bg-white shadow-[0_1px_3px_rgba(0,0,0,0.12)]" : ""}`}>{label}</button>
  );

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto max-w-2xl">
        <BackBar to={`/service/${id}`} label="Service" />
        <div className="px-4 pt-0.5"><h1 className="tg-title">{status?.review ? "Edit your review" : "Write a review"}</h1></div>

        <div className="tg-card mx-4 mt-4 flex items-center gap-3 px-3.5 py-2.5">
          {cover ? <img src={cover} alt="" className="h-[52px] w-[52px] shrink-0 rounded-xl object-cover" /> : <span className="grid h-[52px] w-[52px] shrink-0 place-items-center rounded-xl bg-background text-muted-foreground"><ImageIcon className="h-5 w-5" /></span>}
          <div className="min-w-0 flex-1">
            <div className="truncate text-[16px] font-semibold">{service.title}</div>
            <div className="truncate text-[13px] text-muted-foreground">{providerName}{contactLine ? ` · ${contactLine}` : ""}</div>
          </div>
        </div>

        <div className="tg-card mx-4 mt-3 px-3.5 pb-4 pt-[18px] text-center">
          <div className="text-[17px] font-bold text-navy">How would you rate it?</div>
          <div role="radiogroup" aria-label="Rating" className="mt-2.5 flex justify-center gap-0.5">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} star${n > 1 ? "s" : ""}`} onClick={() => setRating(n)} className="p-0.5">
                <Star className={`h-[42px] w-[42px] transition-transform active:scale-90 ${n <= rating ? "fill-[#F59E0B] text-[#F59E0B]" : "text-[#C7C7CC]"}`} strokeWidth={n <= rating ? 2 : 1.6} />
              </button>
            ))}
          </div>
          <div className={`mt-1.5 h-5 text-[15px] font-semibold ${rating ? "text-[#B45309]" : "text-muted-foreground"}`}>{rating ? WORDS[rating] : "Tap a star"}</div>
        </div>

        <div className="px-4 pb-2 pt-5"><h2 className="tg-h2 text-[18px]">Did you hire them?</h2></div>
        <div className="mx-4 flex gap-1.5 rounded-xl bg-[rgba(118,118,128,0.12)] p-[3px]">
          {seg("yes", "Yes, job done")}{seg("not_yet", "Not yet")}{seg("no", "No")}
        </div>
        <div className="px-5 pt-1.5 text-[13px] text-muted-foreground">Reviews from customers who hired them are marked <b className="text-[#166534]">Hired</b>.</div>

        <div className="px-4 pb-2 pt-5"><h2 className="tg-h2 text-[18px]">What went well?</h2></div>
        <div className="flex flex-wrap gap-2 px-4">
          {TAGS.map((t) => {
            const on = tags.includes(t);
            return (
              <button key={t} type="button" aria-pressed={on} onClick={() => setTags((x) => (on ? x.filter((y) => y !== t) : [...x, t]))}
                className={`inline-flex h-9 items-center gap-1 rounded-full px-3.5 text-[14px] font-semibold ${on ? "bg-[#FFF1E8] text-[#9A3412] shadow-[0_0_0_1.5px_#E8590C]" : "bg-white shadow-[0_0_0_0.5px_rgba(60,60,67,0.2)]"}`}>
                {on ? <Check className="h-3.5 w-3.5" strokeWidth={2.8} /> : null}{t}
              </button>
            );
          })}
        </div>

        <div className="px-4 pb-2 pt-5"><label htmlFor="rv-text" className="tg-h2 block text-[18px]">Tell others about it</label></div>
        <div className="tg-card mx-4 px-3.5 py-3">
          <textarea id="rv-text" value={text} maxLength={MAX} onChange={(e) => setText(e.target.value)} rows={4}
            placeholder={`What did ${providerName} do, and how was it?`}
            className="min-h-[88px] w-full resize-none bg-transparent text-[15px] leading-relaxed outline-none placeholder:text-[#A1A1AA]" />
          <div className="text-right text-[12px] text-muted-foreground">{text.length} / {MAX}</div>
        </div>

        <div className="flex items-baseline justify-between px-4 pb-2 pt-5"><h2 className="tg-h2 text-[18px]">Add photos</h2><span className="text-[13px] text-muted-foreground">Optional</span></div>
        <div className="flex flex-wrap gap-2.5 px-4">
          {photos.map((u) => (
            <div key={u} className="relative">
              <img src={u} alt="" className="h-[76px] w-[76px] rounded-xl object-cover" />
              <button type="button" aria-label="Remove photo" onClick={() => setPhotos((p) => p.filter((x) => x !== u))}
                className="absolute -right-1.5 -top-1.5 grid h-6 w-6 place-items-center rounded-full bg-navy text-white"><X className="h-3.5 w-3.5" /></button>
            </div>
          ))}
          {photos.length < 4 ? (
            <button type="button" aria-label="Add photo" onClick={() => fileRef.current?.click()} disabled={uploading}
              className="grid h-[76px] w-[76px] place-items-center rounded-xl border-[1.5px] border-dashed border-[rgba(60,60,67,0.3)] bg-white text-muted-foreground">
              {uploading ? <Loader2 className="h-6 w-6 animate-spin" /> : <Plus className="h-6 w-6" />}
            </button>
          ) : null}
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => addPhoto(e.target.files?.[0])} />
        </div>

        <p className="mx-5 mt-[18px] text-[13px] leading-relaxed text-muted-foreground">Your name and review are public. Be honest and fair — reviews that are fake or abusive are removed.</p>

        <BottomBar>
          <button type="button" onClick={submit} disabled={!rating || busy || uploading} className="tg-btn h-[52px] w-full text-[17px] disabled:opacity-50">
            {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : null}{status?.review ? "Update review" : "Submit review"}
          </button>
        </BottomBar>
      </div>
    </div>
  );
}
