import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Check, Image as ImageIcon, Loader2, Newspaper, Play, Video, X } from "lucide-react";
import { toast } from "sonner";
import { apiClient } from "@/lib/api";
import { useAuth } from "@/hooks/use-auth";
import { uploadMedia } from "@/lib/upload";
import { usePostAsOptions } from "@/hooks/use-post-as-options";
import { Avatar } from "@/components/tg";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/posts/new")({
  staticData: { hideHeaderOnMobile: true, hideBottomNavOnMobile: true },
  head: () => ({ meta: [{ title: "New post — Tuungane" }] }),
  component: NewPostPage,
});

const TYPES = [
  { v: "work_update", label: "Work update", ph: "Share what you’re working on today…", tone: "bg-[#EEF2F8] text-navy ring-navy" },
  { v: "completed_job", label: "Completed job", ph: "Tell people about a job you just finished…", tone: "bg-green-soft text-[#166534] ring-[#166534]" },
  { v: "available", label: "Available for work", ph: "Let people know when and where you’re available…", tone: "bg-orange-soft text-[#9A3412] ring-[#9A3412]" },
  { v: "before_after", label: "Before & after", ph: "Show the difference you made — add before and after photos…", tone: "bg-[#F3E8FF] text-[#6B21A8] ring-[#6B21A8]" },
  { v: "new_service", label: "New service", ph: "Announce a new service you now offer…", tone: "bg-[#E0F2FE] text-[#075985] ring-[#075985]" },
  { v: "promotion", label: "Promotion", ph: "Share an offer or discount…", tone: "bg-[#FCE7F3] text-[#9D174D] ring-[#9D174D]" },
] as const;

type MediaItem = { url: string; type: "image" | "video" };
const MAX_MEDIA = 6;
const MAX_TEXT = 1000;

function videoDuration(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const v = document.createElement("video");
    v.preload = "metadata";
    v.onloadedmetadata = () => {
      URL.revokeObjectURL(v.src);
      resolve(v.duration);
    };
    v.onerror = () => reject(new Error("Invalid video"));
    v.src = URL.createObjectURL(file);
  });
}

function NewPostPage() {
  const { user } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();
  const { options: postAs } = usePostAsOptions(user?.id);
  const [asKey, setAsKey] = useState("individual");
  const [type, setType] = useState<(typeof TYPES)[number]["v"]>("work_update");
  const [text, setText] = useState("");
  const [media, setMedia] = useState<MediaItem[]>([]);
  const [svc, setSvc] = useState("");
  const [uploading, setUploading] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [tried, setTried] = useState(false);
  const [posted, setPosted] = useState(false);
  const photoRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLInputElement>(null);

  const { data: myServices = [] } = useQuery({
    queryKey: ["my-services-list", user?.id],
    queryFn: async () => (await apiClient<{ data: any[] }>("/services/me")).data || [],
    enabled: !!user,
  });

  const t = TYPES.find((x) => x.v === type)!;
  const canPost = text.trim().length > 0 || media.length > 0;
  const asOpt = postAs.find((o) => o.key === asKey) || postAs[0];
  const activeService = (myServices as any[]).find((s) => s.id === svc);

  const addFiles = async (files: FileList | null) => {
    if (!files || !user) return;
    setUploading("Preparing upload…");
    try {
      const out: MediaItem[] = [];
      for (const f of Array.from(files).slice(0, MAX_MEDIA - media.length)) {
        const isVideo = f.type.startsWith("video/");
        if (isVideo) {
          if (f.size > 30 * 1024 * 1024) {
            toast.error(`${f.name} is larger than 30 MB`);
            continue;
          }
          const d = await videoDuration(f).catch(() => 999);
          if (d > 60) {
            toast.error(`${f.name} is longer than 60 seconds`);
            continue;
          }
        }
        const url = await uploadMedia(user.id, f, "timeline", (m) => setUploading(m));
        out.push({ url, type: isVideo ? "video" : "image" });
      }
      setMedia((m) => [...m, ...out].slice(0, MAX_MEDIA));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(null);
    }
  };

  const publish = async () => {
    if (!canPost) {
      setTried(true);
      return;
    }
    setSubmitting(true);
    try {
      const body: Record<string, unknown> = {
        text: text.trim(),
        media_urls: media.map((m) => m.url),
        post_type: type,
        service_id: svc || null,
        category_slug: activeService?.category_slug || null,
      };
      if (asOpt?.posted_as_ref_type === "business_page") body.business_page_id = asOpt.posted_as_ref_id;
      await apiClient.post("/social/posts", body);
      qc.invalidateQueries({ queryKey: ["dashboard-data"] });
      qc.invalidateQueries({ queryKey: ["home-feed"] });
      if (svc) qc.invalidateQueries({ queryKey: ["service", svc] });
      setPosted(true);
    } catch (err: any) {
      toast.error(err?.message || "Couldn’t publish your post");
    } finally {
      setSubmitting(false);
    }
  };

  if (posted) {
    return (
      <div className="mx-auto flex min-h-screen w-full max-w-[640px] flex-col bg-background">
        <div className="px-4 pt-5">
          <div className="flex items-center gap-2.5 rounded-[14px] bg-green-soft px-3.5 py-3 text-[15px] font-semibold text-[#166534]">
            <Check className="h-5 w-5" strokeWidth={2.5} /> Posted to the community feed
          </div>
          <h1 className="mb-3 mt-5 text-[28px] font-bold tracking-[-0.022em] text-navy">Your post</h1>
        </div>
        <div className="flex-1 px-4">
          <article className="tg-card overflow-hidden">
            <div className="flex items-center gap-2.5 px-3.5 pb-2.5 pt-3.5">
              <Avatar name={asOpt?.name} src={asOpt?.avatar_url} size={40} />
              <div className="min-w-0 flex-1">
                <div className="text-[15px] font-semibold">{asOpt?.name || "You"}</div>
                <div className="text-[12px] text-muted-foreground">Just now</div>
              </div>
              <span className={cn("tg-pill", t.tone.split(" ring-")[0])}>{t.label}</span>
            </div>
            {text.trim() ? <p className="mx-3.5 mb-2.5 whitespace-pre-line text-[15px] leading-relaxed">{text.trim()}</p> : null}
            {media[0] ? (
              media[0].type === "video" ? (
                <video src={media[0].url} className="h-[220px] w-full object-cover" controls />
              ) : (
                <img src={media[0].url} alt="" className="h-[220px] w-full object-cover" />
              )
            ) : null}
            {activeService ? (
              <Link to="/service/$id" params={{ id: activeService.id }} className="mx-3.5 my-2.5 flex items-center gap-2 rounded-xl bg-background px-3 py-2.5 text-[14px] font-semibold text-navy">
                {activeService.title}
              </Link>
            ) : null}
          </article>
        </div>
        <div className="flex flex-col gap-2.5 px-4 pb-[calc(28px+env(safe-area-inset-bottom))] pt-3">
          <Link to="/feed" className="tg-btn w-full">View on feed</Link>
          <button
            type="button"
            className="tg-btn-2 w-full"
            onClick={() => {
              setText("");
              setMedia([]);
              setSvc("");
              setType("work_update");
              setPosted(false);
            }}
          >
            Write another post
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-[640px] flex-col bg-background md:pt-6">
      <div className="tg-glass sticky top-0 z-10 flex h-14 items-center justify-between border-b-[0.5px] border-[rgba(60,60,67,0.14)] px-2 md:rounded-t-2xl">
        <button type="button" onClick={() => nav({ to: "/feed" })} className="flex h-11 items-center px-2.5 text-[17px] text-orange-ink">
          Cancel
        </button>
        <span className="text-[17px] font-semibold text-navy">New post</span>
        <button
          type="button"
          onClick={publish}
          disabled={submitting || !!uploading}
          aria-disabled={!canPost}
          className={cn("mr-1.5 flex h-[34px] items-center gap-1.5 rounded-full bg-orange-ink px-4 text-[15px] font-semibold text-white", (!canPost || submitting) && "opacity-45")}
        >
          {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Post
        </button>
      </div>

      <div className="flex flex-col gap-4 px-4 pb-8 pt-4">
        {postAs.length > 1 ? (
          <div>
            <div className="mb-2 text-[13px] font-semibold text-muted-foreground">Post as</div>
            <div className="flex gap-2">
              {postAs.slice(0, 3).map((o) => (
                <button
                  key={o.key}
                  type="button"
                  onClick={() => setAsKey(o.key)}
                  aria-pressed={asKey === o.key}
                  className={cn(
                    "flex min-w-0 flex-1 items-center gap-2 rounded-[14px] px-2.5 py-2 text-left",
                    asKey === o.key ? "bg-[#FFF8F3] shadow-[0_0_0_1.5px_#E8590C]" : "bg-white shadow-[0_0_0_0.5px_rgba(60,60,67,0.2)]",
                  )}
                >
                  <Avatar name={o.name} src={o.avatar_url} size={32} />
                  <span className="min-w-0">
                    <span className="block truncate text-[14px] font-semibold">{o.name}</span>
                    <span className="block text-[12px] text-muted-foreground">{o.posted_as_type === "individual" ? "Personal" : "Business page"}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : null}

        <div>
          <div className="mb-2 text-[13px] font-semibold text-muted-foreground">What kind of post?</div>
          <div className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5">
            {TYPES.map((x) => (
              <button
                key={x.v}
                type="button"
                onClick={() => setType(x.v)}
                aria-pressed={type === x.v}
                className={cn(
                  "h-[34px] shrink-0 rounded-full px-3.5 text-[13px] font-semibold",
                  type === x.v ? cn(x.tone, "ring-[1.5px]") : "bg-white text-[#1C1C1E] shadow-[0_0_0_0.5px_rgba(60,60,67,0.2)]",
                )}
              >
                {x.label}
              </button>
            ))}
          </div>
        </div>

        <div className="tg-card px-3.5 py-3">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value.slice(0, MAX_TEXT))}
            rows={6}
            placeholder={t.ph}
            aria-label="Post text"
            className="w-full resize-none bg-transparent text-[17px] leading-relaxed outline-none"
          />
          <div className="text-right text-[12px] text-muted-foreground">{text.length} / {MAX_TEXT}</div>
        </div>

        <div>
          <div className="mb-2 flex items-baseline justify-between">
            <span className="text-[13px] font-semibold text-muted-foreground">Photos &amp; videos</span>
            <span className="tg-sub">{media.length} / {MAX_MEDIA}</span>
          </div>
          {media.length ? (
            <div className="mb-2.5 grid grid-cols-3 gap-2">
              {media.map((m, i) => (
                <div key={m.url} className="relative aspect-square overflow-hidden rounded-xl bg-[#E9E9EE]">
                  {m.type === "video" ? <video src={m.url} className="h-full w-full object-cover" muted /> : <img src={m.url} alt="" className="h-full w-full object-cover" />}
                  {m.type === "video" ? (
                    <span className="absolute bottom-1.5 left-1.5 flex items-center gap-1 rounded-lg bg-black/60 px-1.5 py-0.5 text-[10px] font-bold text-white">
                      <Play className="h-2.5 w-2.5 fill-white" /> Video
                    </span>
                  ) : null}
                  <button type="button" aria-label="Remove" onClick={() => setMedia((x) => x.filter((_, j) => j !== i))} className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/55 text-white">
                    <X className="h-3 w-3" strokeWidth={3} />
                  </button>
                </div>
              ))}
            </div>
          ) : null}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" disabled={media.length >= MAX_MEDIA || !!uploading} onClick={() => photoRef.current?.click()} className="tg-btn-2 h-[46px] bg-white text-[15px] shadow-[0_0_0_0.5px_rgba(60,60,67,0.2)] disabled:opacity-40">
              <ImageIcon className="h-[19px] w-[19px] text-green" /> Photo
            </button>
            <button type="button" disabled={media.length >= MAX_MEDIA || !!uploading} onClick={() => videoRef.current?.click()} className="tg-btn-2 h-[46px] bg-white text-[15px] shadow-[0_0_0_0.5px_rgba(60,60,67,0.2)] disabled:opacity-40">
              <Video className="h-[19px] w-[19px] text-orange-ink" /> Video
            </button>
          </div>
          <input ref={photoRef} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
          <input ref={videoRef} type="file" accept="video/mp4,video/quicktime,video/webm" hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
          {uploading ? (
            <div className="mt-2 flex items-center gap-2 text-[13px] text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />{uploading}</div>
          ) : (
            <div className="mt-2 tg-sub">Up to 6 files. Images (JPG, PNG, WebP) and short videos (MP4, max 30 MB).</div>
          )}
        </div>

        {(myServices as any[]).length ? (
          <div>
            <div className="mb-2 text-[13px] font-semibold text-muted-foreground">Link a service (optional)</div>
            <div className="tg-card overflow-hidden">
              {[{ id: "", title: "No linked service" }, ...(myServices as any[])].map((s) => (
                <button
                  key={s.id || "none"}
                  type="button"
                  onClick={() => setSvc(s.id)}
                  className="flex w-full items-center gap-3 border-b-[0.5px] border-[rgba(60,60,67,0.12)] px-3.5 py-3 text-left last:border-0"
                >
                  <span className="flex-1 truncate text-[15px]">{s.title}</span>
                  {svc === s.id ? <Check className="h-[18px] w-[18px] text-orange-ink" strokeWidth={2.5} /> : null}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        <div className="flex items-center gap-2 rounded-xl bg-[#EEF2F8] px-3 py-2.5 text-[13px] text-navy">
          <Newspaper className="h-4 w-4 shrink-0" />
          Will appear on the community feed and on your timeline.
        </div>
        {tried && !canPost ? <div className="text-center text-[13px] font-semibold text-[#B42318]">Write something or add a photo or video to post.</div> : null}
      </div>
    </div>
  );
}
