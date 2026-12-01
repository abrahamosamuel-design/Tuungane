import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { ImagePlus, Loader2, ShoppingBag, Check } from "lucide-react";
import { toast } from "sonner";
import { apiClient } from "@/lib/api";
import { useAuth } from "@/hooks/use-auth";
import { uploadMedia } from "@/lib/upload";
import { EmptyCard, GroupList, Pill, Toast } from "@/components/tg";
import { AffHeader, type AffProduct, fmt } from "@/components/affiliate/shared";

export const Route = createFileRoute("/_authenticated/affiliate/sell")({
  staticData: { hideHeaderOnMobile: true, hideBottomNavOnMobile: true },
  head: () => ({ meta: [{ title: "Promote your product — Tuungane" }] }),
  component: SellPage,
});

type Mine = AffProduct & { affiliates: number; clicks: number };

function SellPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [source, setSource] = useState<string>("external"); // service id or "external"
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [destination, setDestination] = useState("");
  const [image, setImage] = useState<string | null>(null);
  const [cpc, setCpc] = useState("150");
  const [cpv, setCpv] = useState("4");
  const [budget, setBudget] = useState("100000");
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const { data: services = [] } = useQuery({
    queryKey: ["my-services", user?.id],
    queryFn: async () => (await apiClient<{ data: any[] }>("/services/me")).data || [],
    enabled: !!user,
  });
  const { data: mine = [] } = useQuery({
    queryKey: ["affiliate-my-products", user?.id],
    queryFn: async () => (await apiClient<{ data: Mine[] }>("/affiliate/products/mine")).data || [],
    enabled: !!user,
  });

  const pickImage = async (f?: File) => {
    if (!f || !user) return;
    if (f.size > 3 * 1024 * 1024) { toast.error("Image must be 3MB or less"); return; }
    setUploading(true);
    try { setImage(await uploadMedia(user.id, f, "service-images")); }
    catch { toast.error("Image upload failed"); }
    finally { setUploading(false); if (fileRef.current) fileRef.current.value = ""; }
  };

  const fromService = source !== "external";
  const budgetN = Number(budget) || 0;
  const cpcN = Number(cpc) || 0;
  const estClicks = cpcN > 0 ? Math.floor(budgetN / cpcN) : 0;

  const submit = async () => {
    if (!fromService && !title.trim()) { toast.error("Product name is required"); return; }
    if (!fromService && !/^https:\/\//i.test(destination.trim())) { toast.error("Add a product link that starts with https://"); return; }
    if (cpcN <= 0 && !(Number(cpv) > 0)) { toast.error("Set a pay per click or per view"); return; }
    if (budgetN < 10000) { toast.error("Budget must be at least UGX 10,000"); return; }
    setBusy(true);
    try {
      await apiClient.post("/affiliate/products", {
        service_id: fromService ? source : undefined,
        title: title.trim() || undefined,
        description: description.trim() || undefined,
        destination_url: fromService ? undefined : destination.trim(),
        image_url: image || undefined,
        cpc_ugx: cpcN,
        cpv_ugx: Number(cpv) || 0,
        budget_ugx: budgetN,
      });
      setDone(true);
      setTitle(""); setDescription(""); setDestination(""); setImage(null);
      qc.invalidateQueries({ queryKey: ["affiliate-my-products"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not submit product");
    } finally {
      setBusy(false);
    }
  };

  const setStatus = async (p: Mine, status: string) => {
    try {
      await apiClient.patch(`/affiliate/products/${p.id}/status`, { status });
      qc.invalidateQueries({ queryKey: ["affiliate-my-products"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not update product");
    }
  };

  return (
    <div className="min-h-screen bg-background pb-16">
      <div className="mx-auto max-w-2xl">
        <AffHeader backTo="/affiliate" />
        <div className="px-4 pt-0.5">
          <h1 className="tg-title">Promote your product</h1>
          <p className="mt-1 text-[15px] text-muted-foreground">Affiliates share it on their social media. You only pay for real clicks and verified views.</p>
        </div>

        {done && <div className="mx-4 mt-4"><Toast>Submitted · it goes live once our team confirms your budget payment</Toast></div>}

        <div className="tg-card mx-4 mt-4 flex flex-col gap-4 p-4">
          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-semibold text-muted-foreground">What are you promoting?</span>
            <select value={source} onChange={(e) => setSource(e.target.value)} className="tg-input-soft">
              <option value="external">A product or page (link)</option>
              {services.map((s: any) => <option key={s.id} value={s.id}>My service: {s.title}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-semibold text-muted-foreground">Name{fromService ? " (optional)" : ""}</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} className="tg-input-soft"
              placeholder={fromService ? "Uses your service name" : "e.g. Solar lantern 20W"} />
          </label>
          {!fromService && (
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-semibold text-muted-foreground">Product link</span>
              <input value={destination} onChange={(e) => setDestination(e.target.value)} inputMode="url" className="tg-input-soft" placeholder="https://…" />
            </label>
          )}
          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-semibold text-muted-foreground">Short description</span>
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} maxLength={1000} className="tg-input-soft resize-none"
              placeholder="What should affiliates say about it?" />
          </label>
          <div>
            <span className="mb-1.5 block text-[13px] font-semibold text-muted-foreground">Image{fromService ? " (optional — uses your cover photo)" : ""}</span>
            <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading}
              className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-black/15 bg-white text-muted-foreground">
              {image ? <img src={image} alt="" className="h-full w-full object-cover" /> : uploading ? <Loader2 className="h-6 w-6 animate-spin" /> : <ImagePlus className="h-6 w-6" />}
            </button>
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => pickImage(e.target.files?.[0])} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-semibold text-muted-foreground">Pay per click (UGX)</span>
              <input value={cpc} onChange={(e) => setCpc(e.target.value.replace(/[^0-9]/g, ""))} inputMode="numeric" className="tg-input-soft" />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-semibold text-muted-foreground">Pay per view (UGX)</span>
              <input value={cpv} onChange={(e) => setCpv(e.target.value.replace(/[^0-9]/g, ""))} inputMode="numeric" className="tg-input-soft" />
            </label>
          </div>
          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-semibold text-muted-foreground">Total budget (UGX)</span>
            <input value={budget} onChange={(e) => setBudget(e.target.value.replace(/[^0-9]/g, ""))} inputMode="numeric" className="tg-input-soft" />
            {estClicks > 0 && <span className="text-[12px] text-muted-foreground">About {fmt(estClicks)} clicks if spent on clicks only. Promotion stops when the budget runs out.</span>}
          </label>
          <button type="button" onClick={submit} disabled={busy} className="tg-btn w-full">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}Submit for review
          </button>
        </div>

        <div className="px-4 pb-2 pt-6"><h2 className="tg-h2 text-[20px]">Your products</h2></div>
        {mine.length === 0 ? (
          <div className="mx-4"><EmptyCard title="Nothing submitted yet" sub="Products you submit show up here with their stats." /></div>
        ) : (
          <GroupList className="mx-4">
            {mine.map((p) => (
              <div key={p.id} className="tg-row items-start">
                {p.image_url ? <img src={p.image_url} alt="" className="h-11 w-11 rounded-xl object-cover" />
                  : <span className="grid h-11 w-11 place-items-center rounded-xl bg-orange-soft text-orange-ink"><ShoppingBag className="h-5 w-5" /></span>}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-[15px] font-semibold">{p.title}</span>
                    <Pill tone={p.status === "active" ? "green" : p.status === "pending" ? "amber" : "gray"}>
                      {{ active: "Live", pending: "Waiting for approval", paused: "Paused", ended: "Ended" }[p.status]}
                    </Pill>
                  </div>
                  <div className="text-[13px] text-muted-foreground">
                    {p.affiliates} affiliate{p.affiliates === 1 ? "" : "s"} · {fmt(p.clicks)} clicks · UGX {fmt(p.spent_ugx)} of {fmt(p.budget_ugx)} spent
                  </div>
                  <div className="mt-1.5 flex gap-3 text-[13px] font-semibold">
                    {p.status === "active" && <button type="button" onClick={() => setStatus(p, "paused")} className="text-navy">Pause</button>}
                    {p.status === "paused" && <button type="button" onClick={() => setStatus(p, "active")} className="text-orange-ink">Resume</button>}
                    {p.status !== "ended" && <button type="button" onClick={() => setStatus(p, "ended")} className="text-[#B42318]">End</button>}
                  </div>
                </div>
              </div>
            ))}
          </GroupList>
        )}
      </div>
    </div>
  );
}
