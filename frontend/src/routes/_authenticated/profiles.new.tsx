import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useState, useRef, useEffect } from "react";
import { ChevronLeft, ImagePlus, X, Check, Zap, Plus, Trash2, Loader2, Star, User as UserIcon, Building2 } from "lucide-react";
import { apiClient } from "@/lib/api";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "sonner";
import { uploadMedia } from "@/lib/upload";
import { SERVICE_CATEGORIES } from "@/data/service-categories";
import { useCreditWallet } from "@/hooks/use-credits";
import { useBoostPricing, activateBoost } from "@/hooks/use-boosts";
import { LocationAutocomplete } from "@/components/LocationAutocomplete";
import { filterDistricts, filterTowns } from "@/data/uganda-locations";
import { Pill } from "@/components/tg";

export const Route = createFileRoute("/_authenticated/profiles/new")({
  validateSearch: (search: Record<string, unknown>): { edit?: string } =>
    typeof search.edit === "string" && search.edit ? { edit: search.edit } : {},
  staticData: { hideHeaderOnMobile: true, hideBottomNavOnMobile: true, hideBottomNav: true, hideFooter: true },
  head: () => ({ meta: [{ title: "List a service — Tuungane" }] }),
  component: NewProfile,
});

const STEPS = ["Basics", "Details", "Packages", "Promote"] as const;

function slugify(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

function formatUgx(n: number) {
  return `UGX ${Math.round(n).toLocaleString("en-UG")}`;
}

type ServicePackageInput = {
  details: string;
  price: string;
};

function NewProfile() {
  const { user } = useAuth();
  const nav = useNavigate();
  const { balance } = useCreditWallet();
  const { edit } = Route.useSearch();

  // Form state
  const [name, setName] = useState("");
  const [categorySlug, setCategorySlug] = useState(SERVICE_CATEGORIES[0].slug);
  const [subcategory, setSubcategory] = useState(SERVICE_CATEGORIES[0].services[0].service);
  const [packages, setPackages] = useState<ServicePackageInput[]>([{ details: "", price: "" }]);
  const [district, setDistrict] = useState("");
  const [town, setTown] = useState("");
  const [bio, setBio] = useState("");
  const [promoId, setPromoId] = useState("free");
  const [images, setImages] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);
  
  const [businesses, setBusinesses] = useState<any[]>([]);
  const [attachTo, setAttachTo] = useState<string>("individual");
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    (async () => {
      try {
        const { data } = await apiClient<{ data: any[] }>('/profiles/public/me');
        if (data && data.length > 0) {
          setBusinesses(data);
        }
      } catch (err) {
        console.error("Could not fetch businesses", err);
      }
      
      if (edit) {
        try {
          const { data } = await apiClient<{ data: any }>(`/services/detail/${edit}`);
          if (data) {
            setName(data.title || data.name || "");
            setCategorySlug(data.category_slug || SERVICE_CATEGORIES[0].slug);
            setSubcategory(data.subcategory || SERVICE_CATEGORIES[0].services[0].service);
            setDistrict(data.district || data.profile?.district || "");
            setTown(data.town || data.profile?.town || "");
            setBio(data.description || data.bio || "");
            setPromoId(data.promo_plan || "free");
            
            const imageUrls = data.photos || data.media?.map((m: any) => m.url) || data.images || [];
            setImages(imageUrls);
            setAttachTo(data.attach_to || "individual");

            let loadedPackages: ServicePackageInput[] = [];
            if (Array.isArray(data.packages) && data.packages.length > 0) {
              loadedPackages = data.packages.map((p: any) => ({
                details: p.details || "",
                price: p.price != null ? String(p.price) : "",
              }));
            } else if (
              typeof data.price_note === "string" &&
              data.price_note.trim().startsWith("[")
            ) {
              try {
                const parsed = JSON.parse(data.price_note);
                if (Array.isArray(parsed) && parsed.length > 0) {
                  loadedPackages = parsed.map((p: any) => ({
                    details: p.details || "",
                    price: p.price != null ? String(p.price) : "",
                  }));
                }
              } catch {
                // fallback below
              }
            }

            if (loadedPackages.length === 0) {
              const fallbackPrice =
                data.price_fixed_ugx?.toString() ||
                data.price_min_ugx?.toString() ||
                data.price?.toString() ||
                "";
              const fallbackDetails =
                data.price_note && data.price_note !== "contact"
                  ? data.price_note
                  : "";
              loadedPackages = [{ details: fallbackDetails, price: fallbackPrice }];
            }
            setPackages(loadedPackages);
          }
        } catch (err) {
          toast.error("Could not fetch service details for editing");
        }
      }
    })();
  }, [edit]);

  const cat = SERVICE_CATEGORIES.find(c => c.slug === categorySlug) ?? SERVICE_CATEGORIES[0];

  const handleCatChange = (slug: string) => {
    setCategorySlug(slug);
    const newCat = SERVICE_CATEGORIES.find(c => c.slug === slug) ?? SERVICE_CATEGORIES[0];
    setSubcategory(newCat.services[0].service);
  };

  const updatePackage = (index: number, field: keyof ServicePackageInput, value: string) => {
    setPackages((prev) =>
      prev.map((pkg, idx) => (idx === index ? { ...pkg, [field]: value } : pkg))
    );
  };

  const addPackage = () => {
    setPackages((prev) => [...prev, { details: "", price: "" }]);
  };

  const removePackage = (index: number) => {
    setPackages((prev) => (prev.length > 1 ? prev.filter((_, idx) => idx !== index) : prev));
  };

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (!files.length || !user) return;
    if (images.length + files.length > 5) { toast.error("Max 5 images"); return; }
    
    const validFiles = files.filter(f => f.size <= 3 * 1024 * 1024);
    if (validFiles.length < files.length) {
      toast.error("Images must be 3MB or less");
    }
    if (validFiles.length === 0) return;

    setUploadingImg(true);
    try {
      const urls = await Promise.all(validFiles.map(f => uploadMedia(user.id, f, "service-images")));
      setImages(prev => [...prev, ...urls]);
    } catch (err) { console.error("Upload error:", err); toast.error("Image upload failed"); }
    finally { setUploadingImg(false); if (fileRef.current) fileRef.current.value = ""; }
  };


  // ---- Wizard state ----
  const [step, setStep] = useState(0);
  const [done, setDone] = useState<null | { serviceId?: string; slug?: string; id?: string; boosted: boolean }>(null);
  const boostOptions = useBoostPricing("boost_profile");
  const selectedBoost = boostOptions.find((b) => b.id === promoId) ?? null;
  const notEnoughCredits = !!selectedBoost && selectedBoost.credits_required > (balance ?? 0);

  const cleanedPackages = packages.map((p) => ({ details: p.details.trim(), price: Number(p.price) || 0 }));
  const validPackages = cleanedPackages.filter((p) => p.details.length > 0 && p.price > 0);
  const hasIncompletePackage = cleanedPackages.some(
    (p) => (p.details.length > 0 && p.price <= 0) || (p.details.length === 0 && p.price > 0)
  );
  const lowestPrice = validPackages.length ? Math.min(...validPackages.map((p) => p.price)) : 0;

  const validateStep = (s: number): string | null => {
    if (s === 0 && !name.trim()) return "Service name is required";
    if (s === 1) {
      if (!district || !town) return "Location (District and Town) is required";
      if (images.length < 1) return "Add at least 1 photo";
    }
    if (s === 2 && (validPackages.length === 0 || hasIncompletePackage))
      return "Please enter both the details and price for each package";
    return null;
  };

  const next = () => {
    const err = validateStep(step);
    if (err) { toast.error(err); return; }
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
    window.scrollTo({ top: 0 });
  };
  const back = () => {
    if (step === 0) { nav({ to: "/" }); return; }
    setStep((s) => s - 1);
  };

  const submit = async () => {
    if (!user) return;
    for (let s = 0; s < 3; s++) {
      const err = validateStep(s);
      if (err) { toast.error(err); setStep(s); return; }
    }
    if (!edit && notEnoughCredits) { toast.error("Not enough credits for this boost"); return; }
    setBusy(true);
    const slug = `${slugify(name) || "profile"}-${Math.random().toString(36).slice(2, 8)}`;
    try {
      const url = edit ? `/services/${edit}` : `/profiles/public`;
      const method = edit ? "PATCH" : "POST";
      const payload = edit
        ? {
            title: name.trim(),
            category_slug: categorySlug,
            subcategory,
            description: bio || "",
            district,
            town,
            packages: validPackages,
            photos: images,
          }
        : {
            profile_type: "individual",
            slug,
            name: name.trim(),
            category_slug: categorySlug,
            subcategory,
            district,
            town,
            bio: bio || "",
            packages: validPackages,
            attach_to: attachTo,
            images,
            promo_plan: selectedBoost ? selectedBoost.id : null,
          };

      const { data } = await apiClient<{ data: { id: string; slug: string; serviceId?: string } }>(url, {
        method,
        body: JSON.stringify(payload),
      });

      if (edit) {
        toast.success("Service updated!");
        nav({ to: `/service/${data.id ?? edit}`, search: { welcome: "1" } as any });
        return;
      }

      let boosted = false;
      if (selectedBoost && data.serviceId) {
        try {
          await activateBoost(selectedBoost.id, "profile_service", data.serviceId);
          boosted = true;
        } catch (err) {
          toast.error(err instanceof Error ? `Listed, but boost failed: ${err.message}` : "Listed, but boost failed");
        }
      }
      setDone({ serviceId: data.serviceId, slug: data.slug, id: data.id, boosted });
      window.scrollTo({ top: 0 });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create service");
    } finally {
      setBusy(false);
    }
  };

  const viewListing = () => {
    if (!done) return;
    if (done.serviceId) nav({ to: `/service/${done.serviceId}`, search: { welcome: "1" } as any });
    else if (done.slug) nav({ to: `/p/$slug`, params: { slug: done.slug }, search: { welcome: "1" } as never });
  };

  const resetForm = () => {
    setDone(null); setStep(0); setName(""); setBio(""); setImages([]); setPackages([{ details: "", price: "" }]);
    setPromoId("free");
  };

  // ---- Success screen ----
  if (done) {
    return (
      <div className="min-h-screen bg-background">
        <div className="mx-auto flex max-w-md flex-col items-center px-6 pt-20 pb-10 text-center">
          <div className="grid h-20 w-20 place-items-center rounded-full bg-green-soft">
            <Check className="h-10 w-10 text-green" strokeWidth={3} />
          </div>
          <h1 className="tg-title mt-6">Your service is live</h1>
          <p className="tg-sub mt-2">
            People nearby can now find <b className="text-foreground">{name}</b>
            {done.boosted && selectedBoost ? ` — boosted for ${Math.round(selectedBoost.duration_hours / 24) || 1} day(s).` : "."}
          </p>
          <div className="tg-card mt-6 w-full overflow-hidden text-left">
            {images[0] && <img src={images[0]} alt="" className="h-40 w-full object-cover" />}
            <div className="p-4">
              <div className="flex items-center gap-2">
                <Pill tone="green">Live</Pill>
                {done.boosted && <Pill tone="orange">Boosted</Pill>}
              </div>
              <div className="mt-2 font-semibold">{name}</div>
              <div className="text-sm text-muted-foreground">{subcategory} · {town}{district ? `, ${district}` : ""}</div>
              {lowestPrice > 0 && <div className="mt-1 text-sm font-semibold">From {formatUgx(lowestPrice)}</div>}
            </div>
          </div>
          <button type="button" onClick={viewListing} className="tg-btn mt-6 w-full">View my listing</button>
          <button type="button" onClick={resetForm} className="tg-btn-2 mt-3 w-full">List another service</button>
          <Link to="/" className="mt-4 text-sm font-semibold text-orange-ink">Back to home</Link>
        </div>
      </div>
    );
  }

  const isLast = step === STEPS.length - 1;

  return (
    <div className="min-h-screen bg-background">
      {/* Top bar */}
      <div className="tg-glass sticky top-0 z-30">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
          <button type="button" onClick={back} className="tg-ibtn" aria-label="Back">
            <ChevronLeft className="h-5 w-5" />
          </button>
          <div className="text-center">
            <div className="text-[15px] font-semibold">{edit ? "Edit service" : "List your service"}</div>
            <div className="text-xs text-muted-foreground">Step {step + 1} of {STEPS.length} · {STEPS[step]}</div>
          </div>
          <div className="w-10" />
        </div>
        <div className="mx-auto flex max-w-2xl gap-1.5 px-4 pb-3">
          {STEPS.map((s, i) => (
            <div key={s} className={`h-1 flex-1 rounded-full ${i <= step ? "bg-orange" : "bg-black/10"}`} />
          ))}
        </div>
      </div>

      <div className="mx-auto max-w-2xl px-4 pb-32 pt-5">
        {step === 0 && (
          <div className="space-y-6">
            <div>
              <h1 className="tg-title">What do you offer?</h1>
              <p className="tg-sub mt-1">Start with the basics. You can change these later.</p>
            </div>

            {businesses.length > 0 && !edit && (
              <section>
                <div className="mb-2 text-sm font-semibold">Post as</div>
                <div className="tg-card divide-y divide-black/5">
                  {[{ id: "individual", name: "Myself", sub: "Individual provider", biz: false }, ...businesses.map((b: any) => ({ id: b.id, name: b.name, sub: "Business page", biz: true }))].map((o) => (
                    <button key={o.id} type="button" onClick={() => setAttachTo(o.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
                      <span className="grid h-9 w-9 place-items-center rounded-full bg-orange-soft text-orange-ink">
                        {o.biz ? <Building2 className="h-4 w-4" /> : <UserIcon className="h-4 w-4" />}
                      </span>
                      <span className="flex-1">
                        <span className="block text-[15px] font-medium">{o.name}</span>
                        <span className="block text-xs text-muted-foreground">{o.sub}</span>
                      </span>
                      <span className={`grid h-5 w-5 place-items-center rounded-full border-2 ${attachTo === o.id ? "border-orange bg-orange" : "border-black/20"}`}>
                        {attachTo === o.id && <Check className="h-3 w-3 text-white" strokeWidth={3} />}
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            )}

            <section>
              <label className="mb-2 block text-sm font-semibold" htmlFor="svc-name">Service name</label>
              <input id="svc-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80}
                placeholder="e.g. Home deep cleaning" className="tg-input w-full" />
            </section>

            <section>
              <div className="mb-2 text-sm font-semibold">Category</div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {SERVICE_CATEGORIES.map((c) => (
                  <button key={c.slug} type="button" onClick={() => handleCatChange(c.slug)}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-sm font-medium transition ${categorySlug === c.slug ? "border-navy bg-navy text-white" : "border-black/10 bg-white"}`}>
                    <span className="text-base">{c.icon}</span>
                    <span className="line-clamp-2 leading-tight">{c.name}</span>
                  </button>
                ))}
              </div>
            </section>

            <section>
              <div className="mb-2 text-sm font-semibold">Sub-category</div>
              <div className="flex flex-wrap gap-2">
                {cat.services.map((s) => (
                  <button key={s.service} type="button" data-active={subcategory === s.service} onClick={() => setSubcategory(s.service)} className="tg-chip">
                    {s.service}
                  </button>
                ))}
              </div>
            </section>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-6">
            <div>
              <h1 className="tg-title">Tell people more</h1>
              <p className="tg-sub mt-1">Good photos and a clear description get more calls.</p>
            </div>

            <section>
              <label className="mb-2 block text-sm font-semibold" htmlFor="svc-bio">Description</label>
              <textarea id="svc-bio" value={bio} onChange={(e) => setBio(e.target.value)} rows={5} maxLength={1000}
                placeholder="What's included, your experience, working hours…" className="tg-input w-full resize-none" />
              <div className="mt-1 text-right text-xs text-muted-foreground">{bio.length}/1000</div>
            </section>

            <section>
              <div className="mb-2 text-sm font-semibold">Where do you work?</div>
              <div className="grid gap-3 sm:grid-cols-2">
                <LocationAutocomplete label="District" value={district}
                  onChange={(v) => { setDistrict(v); setTown(""); }}
                  suggestions={filterDistricts(district)} placeholder="e.g. Kampala" />
                <LocationAutocomplete label="Town / Area" value={town} onChange={setTown}
                  suggestions={filterTowns(district, town)}
                  placeholder={district ? "Type town…" : "Select district first"} disabled={!district.trim()} />
              </div>
            </section>

            <section>
              <div className="mb-2 flex items-baseline justify-between">
                <span className="text-sm font-semibold">Photos</span>
                <span className="text-xs text-muted-foreground">{images.length}/5 · first photo is the cover</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {images.map((src, i) => (
                  <div key={src + i} className="relative aspect-square overflow-hidden rounded-xl bg-black/5">
                    <img src={src} alt="" className="h-full w-full object-cover" />
                    {i === 0 ? (
                      <span className="absolute left-1.5 top-1.5 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-semibold text-white">Cover</span>
                    ) : (
                      <button type="button" onClick={() => setImages((p) => [p[i], ...p.filter((_, j) => j !== i)])}
                        className="absolute left-1.5 top-1.5 rounded-full bg-black/50 p-1 text-white" aria-label="Make cover">
                        <Star className="h-3 w-3" />
                      </button>
                    )}
                    <button type="button" onClick={() => setImages((p) => p.filter((_, j) => j !== i))}
                      className="absolute right-1.5 top-1.5 rounded-full bg-black/60 p-1 text-white" aria-label="Remove photo">
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
                {images.length < 5 && (
                  <button type="button" onClick={() => fileRef.current?.click()} disabled={uploadingImg}
                    className="flex aspect-square flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-black/15 bg-white text-muted-foreground">
                    {uploadingImg ? <Loader2 className="h-6 w-6 animate-spin" /> : <ImagePlus className="h-6 w-6" />}
                    <span className="text-xs font-medium">{uploadingImg ? "Uploading…" : "Add photo"}</span>
                  </button>
                )}
              </div>
              <p className="mt-2 text-xs text-muted-foreground">JPG or PNG, up to 3MB each.</p>
              <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" onChange={handleImagePick} />
            </section>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-6">
            <div>
              <h1 className="tg-title">Set your prices</h1>
              <p className="tg-sub mt-1">Add one or more packages so customers know what to expect.</p>
            </div>
            <div className="space-y-3">
              {packages.map((pkg, i) => (
                <div key={i} className="tg-card p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <span className="text-sm font-semibold">Package {i + 1}</span>
                    {packages.length > 1 && (
                      <button type="button" onClick={() => removePackage(i)} className="text-muted-foreground" aria-label="Remove package">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  <input value={pkg.details} onChange={(e) => updatePackage(i, "details", e.target.value)}
                    placeholder="What's included, e.g. 2-bedroom deep clean" className="tg-input-soft w-full" />
                  <div className="relative mt-2">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted-foreground">UGX</span>
                    <input value={pkg.price} inputMode="numeric"
                      onChange={(e) => updatePackage(i, "price", e.target.value.replace(/[^0-9]/g, ""))}
                      placeholder="Price" className="tg-input-soft w-full pl-12" />
                  </div>
                </div>
              ))}
              <button type="button" onClick={addPackage} className="tg-btn-2 w-full">
                <Plus className="h-4 w-4" /> Add another package
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-6">
            <div>
              <h1 className="tg-title">{edit ? "Review & save" : "Get seen by more people"}</h1>
              <p className="tg-sub mt-1">{edit ? "Check your changes before saving." : "Boosting is optional — basic listing stays free."}</p>
            </div>

            {!edit && (
              <section>
                <div className="mb-2 flex items-baseline justify-between">
                  <span className="text-sm font-semibold">Promote</span>
                  <span className="text-xs text-muted-foreground">Balance: <b className="text-foreground">{balance ?? 0} credits</b></span>
                </div>
                <div className="tg-card divide-y divide-black/5">
                  {[{ id: "free", label: "No promo", sub: "List for free", credits: 0 }, ...boostOptions.map((b) => ({
                    id: b.id, label: b.label, credits: b.credits_required,
                    sub: (() => {
                      const len = b.duration_hours >= 24 ? `${Math.round(b.duration_hours / 24)} day${b.duration_hours >= 48 ? "s" : ""}` : `${b.duration_hours} hours`;
                      return b.description ? `${len} · ${b.description}` : `Top of results for ${len}`;
                    })(),
                  }))].map((o) => {
                    const active = (promoId || "free") === o.id || (o.id === "free" && !selectedBoost && promoId !== "free" && !boostOptions.some((b) => b.id === promoId));
                    return (
                      <button key={o.id} type="button" onClick={() => setPromoId(o.id)} className="flex w-full items-center gap-3 px-4 py-3.5 text-left">
                        <span className={`grid h-9 w-9 place-items-center rounded-full ${o.credits ? "bg-orange-soft text-orange-ink" : "bg-black/5 text-muted-foreground"}`}>
                          <Zap className="h-4 w-4" />
                        </span>
                        <span className="flex-1">
                          <span className="block text-[15px] font-medium">{o.label}</span>
                          <span className="block text-xs text-muted-foreground">{o.sub}</span>
                        </span>
                        <span className="text-sm font-semibold">{o.credits ? `${o.credits} cr` : "Free"}</span>
                        <span className={`grid h-5 w-5 place-items-center rounded-full border-2 ${active ? "border-orange bg-orange" : "border-black/20"}`}>
                          {active && <Check className="h-3 w-3 text-white" strokeWidth={3} />}
                        </span>
                      </button>
                    );
                  })}
                </div>
                {notEnoughCredits && (
                  <div className="mt-2 rounded-xl bg-orange-soft px-3 py-2 text-sm text-orange-ink">
                    You need {selectedBoost!.credits_required - (balance ?? 0)} more credits.{" "}
                    <Link to="/me/credits" className="font-semibold underline">Top up</Link>
                  </div>
                )}
              </section>
            )}

            <section>
              <div className="mb-2 text-sm font-semibold">Summary</div>
              <div className="tg-card overflow-hidden">
                {images[0] && <img src={images[0]} alt="" className="h-36 w-full object-cover" />}
                <div className="divide-y divide-black/5">
                  {[
                    ["Service", name || "—", 0],
                    ["Category", `${cat.name} · ${subcategory}`, 0],
                    ["Location", town ? `${town}, ${district}` : "—", 1],
                    ["Photos", `${images.length}`, 1],
                    ["Packages", validPackages.length ? `${validPackages.length} · from ${formatUgx(lowestPrice)}` : "—", 2],
                  ].map(([k, v, s]) => (
                    <button key={k as string} type="button" onClick={() => setStep(s as number)} className="flex w-full items-center justify-between gap-4 px-4 py-3 text-left text-sm">
                      <span className="text-muted-foreground">{k}</span>
                      <span className="line-clamp-1 text-right font-medium">{v}</span>
                    </button>
                  ))}
                </div>
              </div>
            </section>
          </div>
        )}
      </div>

      {/* Bottom action bar */}
      <div className="tg-glass fixed inset-x-0 bottom-0 z-30 pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto flex max-w-2xl gap-3 px-4 py-3">
          {step > 0 && (
            <button type="button" onClick={back} className="tg-btn-2 flex-1">Back</button>
          )}
          {isLast ? (
            <button type="button" onClick={submit} disabled={busy || (!edit && notEnoughCredits)} className="tg-btn flex-[2] disabled:opacity-50">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {edit ? "Save changes" : selectedBoost ? `Publish & boost (${selectedBoost.credits_required} cr)` : "Publish listing"}
            </button>
          ) : (
            <button type="button" onClick={next} className="tg-btn flex-[2]">Continue</button>
          )}
        </div>
      </div>
    </div>
  );
}
