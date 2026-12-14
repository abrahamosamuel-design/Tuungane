import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Camera, Check, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { apiClient } from "@/lib/api";
import { useAuth } from "@/hooks/use-auth";
import { uploadMedia } from "@/lib/upload";
import { Avatar, BottomBar, SkeletonBlock } from "@/components/tg";
import { LocationAutocomplete } from "@/components/LocationAutocomplete";
import { filterDistricts, filterTowns } from "@/data/uganda-locations";

export const Route = createFileRoute("/_authenticated/me_/edit")({
  staticData: { hideHeaderOnMobile: true, hideBottomNavOnMobile: true },
  head: () => ({ meta: [{ title: "Edit profile — Tuungane" }] }),
  component: EditProfilePage,
});

type Availability = "available" | "busy" | "away";
type Form = {
  full_name: string; avatar_url: string | null; bio: string; district: string; town: string;
  business_name: string; sp_bio: string; phone: string; whatsapp: string; email: string;
  years_experience: string; availability: Availability; cover_url: string | null;
};

const AVAIL: { value: Availability; label: string }[] = [
  { value: "available", label: "Available" },
  { value: "busy", label: "Busy" },
  { value: "away", label: "Away" },
];

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[13px] font-semibold text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

function EditProfilePage() {
  const { user } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();
  const [form, setForm] = useState<Form | null>(null);
  const [hasSp, setHasSp] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [uploading, setUploading] = useState<"avatar" | "cover" | null>(null);
  const avatarRef = useRef<HTMLInputElement>(null);
  const coverRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!user) return;
    (async () => {
      try {
        const res = await apiClient<{ data: { profile: any; sp: any } }>(`/profiles/full/${user.id}`);
        const p = res.data?.profile ?? {};
        const sp = res.data?.sp ?? null;
        setHasSp(!!sp);
        setForm({
          full_name: p.full_name ?? "", avatar_url: p.avatar_url ?? null, bio: p.bio ?? "",
          district: p.district ?? sp?.district ?? "", town: p.town ?? sp?.town ?? "",
          business_name: sp?.business_name ?? "", sp_bio: sp?.bio ?? "", phone: sp?.phone ?? p.phone ?? "",
          whatsapp: sp?.whatsapp ?? "", email: sp?.email ?? "", years_experience: sp?.years_experience ? String(sp.years_experience) : "",
          availability: (sp?.availability as Availability) || "available", cover_url: sp?.cover_url ?? null,
        });
      } catch {
        toast.error("Couldn’t load your profile");
      }
    })();
  }, [user]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => { setForm((f) => (f ? { ...f, [k]: v } : f)); setSaved(false); };

  const upload = async (kind: "avatar" | "cover", file?: File | null) => {
    if (!file || !user) return;
    if (file.size > 5 * 1024 * 1024) { toast.error("Pictures must be 5MB or less"); return; }
    setUploading(kind);
    try {
      const url = await uploadMedia(user.id, file, kind === "avatar" ? "avatars" : "covers");
      set(kind === "avatar" ? "avatar_url" : "cover_url", url);
    } catch {
      toast.error("Upload failed");
    } finally {
      setUploading(null);
    }
  };

  const save = async () => {
    if (!form || saving) return;
    if (!form.full_name.trim()) { toast.error("Your name is required"); return; }
    const years = form.years_experience.trim() ? Number(form.years_experience) : 0;
    if (!Number.isFinite(years) || years < 0 || years > 80) { toast.error("Enter years of experience as a number"); return; }
    setSaving(true);
    try {
      const profilePatch = {
        full_name: form.full_name.trim(), bio: hasSp ? undefined : form.bio.trim(), avatar_url: form.avatar_url ?? undefined,
        district: form.district.trim() || null, town: form.town.trim() || null,
      };
      const serviceProfilePatch = hasSp ? {
        business_name: form.business_name.trim() || undefined, bio: form.sp_bio.trim(),
        district: form.district.trim() || null, town: form.town.trim() || null,
        phone: form.phone.trim() || null, whatsapp: form.whatsapp.trim() || null, email: form.email.trim() || null,
        years_experience: years, availability: form.availability, cover_url: form.cover_url ?? undefined,
      } : undefined;
      await apiClient.put("/profiles/me/full", { profilePatch, serviceProfilePatch });
      setSaved(true);
      qc.invalidateQueries({ queryKey: ["providerAux"] });
      toast.success("Profile saved");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save");
    } finally {
      setSaving(false);
    }
  };

  const back = user ? `/u/${user.id}` : "/";

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto max-w-2xl">
        <div className="tg-glass sticky top-0 z-20 flex h-[52px] items-center justify-between px-2">
          <Link to={back as never} className="flex h-11 items-center px-2 text-[17px] text-orange-ink">Cancel</Link>
          <span className="text-[17px] font-semibold">Edit profile</span>
          <button type="button" onClick={save} disabled={!form || saving} className="flex h-11 items-center px-2 text-[17px] font-semibold text-orange-ink disabled:opacity-50">Save</button>
        </div>

        {!form ? (
          <div className="space-y-3 p-4"><SkeletonBlock className="h-40" /><SkeletonBlock className="h-64" /></div>
        ) : (
          <>
            {saved && (
              <div className="mx-4 mt-2 flex items-center gap-2 rounded-xl bg-green-soft px-3 py-2.5 text-[14px] font-semibold text-[#166534]">
                <Check className="h-4 w-4" strokeWidth={2.5} />Saved · your public profile is updated
                <button type="button" onClick={() => nav({ to: back as never })} className="ml-auto text-orange-ink">View</button>
              </div>
            )}

            <div className="tg-card mx-4 mt-3 overflow-hidden">
              {hasSp ? (
                <div className="relative h-[110px] bg-[linear-gradient(135deg,#0B1F3A_0%,#1E3A64_55%,#E8590C_140%)]">
                  {form.cover_url ? <img src={form.cover_url} alt="" className="h-full w-full object-cover" /> : null}
                  <button type="button" onClick={() => coverRef.current?.click()} disabled={uploading === "cover"}
                    className="absolute right-2.5 top-2.5 flex h-8 items-center gap-1.5 rounded-full bg-black/40 px-3 text-[13px] font-semibold text-white backdrop-blur">
                    {uploading === "cover" ? <Loader2 className="h-[15px] w-[15px] animate-spin" /> : <Camera className="h-[15px] w-[15px]" />}Change cover
                  </button>
                  <input ref={coverRef} type="file" accept="image/*" className="hidden" onChange={(e) => { void upload("cover", e.target.files?.[0]); e.target.value = ""; }} />
                </div>
              ) : null}
              <div className={`relative flex items-end gap-3 px-3.5 pb-3.5 ${hasSp ? "-mt-9" : "pt-3.5"}`}>
                <button type="button" onClick={() => avatarRef.current?.click()} aria-label="Change profile photo" className="relative rounded-full bg-white p-[3px]">
                  <Avatar name={form.full_name || "You"} src={form.avatar_url} size={76} />
                  <span className="absolute bottom-0 right-0 grid h-[26px] w-[26px] place-items-center rounded-full border-2 border-white bg-navy text-white">
                    {uploading === "avatar" ? <Loader2 className="h-3 w-3 animate-spin" /> : <Camera className="h-[13px] w-[13px]" />}
                  </span>
                </button>
                <button type="button" onClick={() => avatarRef.current?.click()} className="mb-1 text-[15px] font-semibold text-orange-ink">Change photo</button>
                <input ref={avatarRef} type="file" accept="image/*" className="hidden" onChange={(e) => { void upload("avatar", e.target.files?.[0]); e.target.value = ""; }} />
              </div>
            </div>

            <div className="px-4 pb-2 pt-5"><h2 className="tg-h2 text-[18px]">About you</h2></div>
            <div className="tg-card mx-4 flex flex-col gap-3.5 p-3.5">
              <Field label="Your name"><input value={form.full_name} onChange={(e) => set("full_name", e.target.value)} maxLength={80} autoComplete="name" className="tg-input-soft" /></Field>
              {hasSp ? (
                <Field label="Business name (shown on your profile)"><input value={form.business_name} onChange={(e) => set("business_name", e.target.value)} maxLength={80} className="tg-input-soft" /></Field>
              ) : null}
              <Field label="Bio">
                <textarea value={hasSp ? form.sp_bio : form.bio} onChange={(e) => set(hasSp ? "sp_bio" : "bio", e.target.value)} rows={4} maxLength={1000}
                  placeholder="What you do, where you work, what makes you reliable…" className="tg-input-soft resize-none" />
              </Field>
              <div className="grid grid-cols-2 gap-2.5">
                <LocationAutocomplete label="District" value={form.district} onChange={(v) => { set("district", v); set("town", ""); }} suggestions={filterDistricts(form.district)} placeholder="e.g. Kampala" />
                <LocationAutocomplete label="Town / area" value={form.town} onChange={(v) => set("town", v)} suggestions={filterTowns(form.district, form.town)} placeholder={form.district ? "Type town…" : "District first"} disabled={!form.district.trim()} />
              </div>
            </div>

            {hasSp ? (
              <>
                <div className="px-4 pb-2 pt-5">
                  <h2 className="tg-h2 text-[18px]">Contact</h2>
                  <div className="mt-0.5 text-[13px] text-muted-foreground">Who sees your number is set in <Link to="/me/privacy" className="font-semibold text-orange-ink">Contact &amp; privacy</Link>.</div>
                </div>
                <div className="tg-card mx-4 flex flex-col gap-3.5 p-3.5">
                  <Field label="Phone"><input value={form.phone} onChange={(e) => set("phone", e.target.value)} type="tel" inputMode="tel" autoComplete="tel" placeholder="07XX XXX XXX" className="tg-input-soft" /></Field>
                  <Field label="WhatsApp"><input value={form.whatsapp} onChange={(e) => set("whatsapp", e.target.value)} type="tel" inputMode="tel" placeholder="07XX XXX XXX" className="tg-input-soft" /></Field>
                  <Field label="Email"><input value={form.email} onChange={(e) => set("email", e.target.value)} type="email" autoComplete="email" className="tg-input-soft" /></Field>
                </div>

                <div className="px-4 pb-2 pt-5"><h2 className="tg-h2 text-[18px]">Work</h2></div>
                <div className="tg-card mx-4 mb-6 flex flex-col gap-3.5 p-3.5">
                  <Field label="Years of experience"><input value={form.years_experience} onChange={(e) => set("years_experience", e.target.value.replace(/[^0-9]/g, ""))} inputMode="numeric" className="tg-input-soft" /></Field>
                  <div>
                    <div className="mb-1.5 text-[13px] font-semibold text-muted-foreground">Availability</div>
                    <div role="radiogroup" className="grid grid-cols-3 rounded-xl bg-[rgba(118,118,128,0.12)] p-0.5">
                      {AVAIL.map((a) => (
                        <button key={a.value} type="button" role="radio" aria-checked={form.availability === a.value} onClick={() => set("availability", a.value)}
                          className={`h-9 rounded-[10px] text-[14px] font-semibold ${form.availability === a.value ? "bg-white text-navy shadow-[0_2px_6px_rgba(0,0,0,0.08)]" : "text-muted-foreground"}`}>
                          {a.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <div className="h-6" />
            )}

            <BottomBar>
              <button type="button" onClick={save} disabled={saving || !!uploading} className="tg-btn w-full disabled:opacity-50">
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}Save changes
              </button>
            </BottomBar>
          </>
        )}
      </div>
    </div>
  );
}
