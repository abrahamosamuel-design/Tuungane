import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Phone, MessageSquare, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { apiClient } from "@/lib/api";
import { useAuth } from "@/hooks/use-auth";
import { Avatar, BackBar, BottomBar, RadioList, SkeletonBlock } from "@/components/tg";

export const Route = createFileRoute("/_authenticated/me_/privacy")({
  staticData: { hideHeaderOnMobile: true, hideBottomNavOnMobile: true },
  head: () => ({ meta: [{ title: "Contact & privacy — Tuungane" }] }),
  component: PrivacyPage,
});

type PhoneVis = "allow_calls" | "logged_in_only" | "messages_first" | "hidden";
type Policy = "after_request" | "after_accept" | "after_selected" | "never";

const PHONE: { value: PhoneVis; label: string; hint: string }[] = [
  { value: "allow_calls", label: "Allow members to call me", hint: "Phone is shown to any signed-in member who finds you on Tuungane." },
  { value: "logged_in_only", label: "Show phone only to logged-in members", hint: "Default. Phone is shown to signed-in members, never to anonymous visitors." },
  { value: "messages_first", label: "Tuungane messages first", hint: "Phone is hidden by default — members must start a Tuungane conversation first." },
  { value: "hidden", label: "Hide phone number completely", hint: "Phone is never shown. Only Tuungane messages." },
];
const TIMING: { value: Policy; label: string; hint: string }[] = [
  { value: "after_request", label: "After I respond to a request", hint: "Default — phone shown to a member once you’ve responded to their request." },
  { value: "after_selected", label: "Only after the member selects me", hint: "Phone shown only when the member chooses you." },
  { value: "never", label: "Use Tuungane messages only", hint: "Phone never shown. Members can only reach you via Tuungane messages." },
];
const PREVIEW: Record<PhoneVis, string> = {
  allow_calls: "Phone visible to signed-in members",
  logged_in_only: "Phone visible to signed-in members only",
  messages_first: "Number shared after you start chatting",
  hidden: "Reach me through Tuungane messages",
};

function PrivacyPage() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [phone, setPhone] = useState<PhoneVis>("logged_in_only");
  const [policy, setPolicy] = useState<Policy>("after_request");
  const [initial, setInitial] = useState<{ phone: PhoneVis; policy: Policy }>({ phone: "logged_in_only", policy: "after_request" });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const { data } = await apiClient<{ data: { contact_reveal_policy?: Policy; phone_visibility?: PhoneVis } | null }>("/profiles/me/privacy");
        const p = (data?.phone_visibility as PhoneVis) || "logged_in_only";
        // "after_accept" is a legacy value — show it as the closest current option.
        const raw = (data?.contact_reveal_policy as Policy) || "after_request";
        const c: Policy = raw === "after_accept" ? "after_selected" : raw;
        setPhone(p); setPolicy(c); setInitial({ phone: p, policy: c });
      } catch {
        // keep defaults
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const dirty = phone !== initial.phone || policy !== initial.policy;
  const callShown = phone === "allow_calls" || phone === "logged_in_only";
  const name = (user?.user_metadata?.full_name as string) || (user?.user_metadata?.name as string) || "You";

  const save = async () => {
    if (!dirty) return;
    setSaving(true);
    try {
      await apiClient.put("/profiles/me/privacy", { phone_visibility: phone, contact_reveal_policy: policy });
      setInitial({ phone, policy });
      setSaved(true);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto max-w-2xl">
        <BackBar to={user ? `/u/${user.id}` : "/"} label="Profile" />
        <div className="px-4 pt-0.5">
          <h1 className="tg-title">Contact &amp; privacy</h1>
          <div className="mt-1 text-[15px] text-muted-foreground">Choose how customers can reach you.</div>
        </div>

        <div className="mx-4 mt-4 rounded-2xl bg-navy p-3.5 text-white">
          <div className="text-[12px] font-bold tracking-[0.04em] text-[#FFB48A]">WHAT CUSTOMERS SEE</div>
          <div className="mt-2.5 flex items-center gap-2.5">
            <Avatar name={name} src={user?.user_metadata?.avatar_url as string | undefined} size={40} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[15px] font-semibold">{name}</div>
              <div className="text-[13px] text-white/75">{PREVIEW[phone]}</div>
            </div>
          </div>
          <div className={`mt-3 grid gap-2 ${callShown ? "grid-cols-2" : "grid-cols-1"}`}>
            {callShown && (
              <span className="flex h-[38px] items-center justify-center gap-1.5 rounded-[10px] bg-white text-[14px] font-semibold text-navy">
                <Phone className="h-4 w-4" />Call
              </span>
            )}
            <span className="flex h-[38px] items-center justify-center gap-1.5 rounded-[10px] bg-white/15 text-[14px] font-semibold">
              <MessageSquare className="h-4 w-4" />Message
            </span>
          </div>
        </div>

        {loading ? (
          <div className="space-y-3 p-4"><SkeletonBlock className="h-52" /><SkeletonBlock className="h-40" /></div>
        ) : (
          <>
            <div className="px-4 pb-2 pt-[22px]">
              <h2 className="tg-h2 text-[18px]">Phone visibility</h2>
              <div className="mt-0.5 text-[13px] text-muted-foreground">Who can see your phone number on your profile.</div>
            </div>
            <div className="mx-4"><RadioList options={PHONE} value={phone} onChange={(v) => { setPhone(v); setSaved(false); }} /></div>

            {phone !== "hidden" && (
              <>
                <div className="px-4 pb-2 pt-[22px]">
                  <h2 className="tg-h2 text-[18px]">Contact reveal timing</h2>
                  <div className="mt-0.5 text-[13px] text-muted-foreground">When a member who posted a request can see your number.</div>
                </div>
                <div className="mx-4"><RadioList options={TIMING} value={policy} onChange={(v) => { setPolicy(v); setSaved(false); }} /></div>
              </>
            )}
            <p className="mx-5 mt-3 text-[13px] leading-relaxed text-muted-foreground">
              Your number is never shown to people who aren’t signed in. Tuungane messages are always available.
            </p>
          </>
        )}

        <BottomBar>
          <div className="w-full">
            {saved && <div className="mb-2 text-center text-[13px] font-semibold text-[#166534]">Saved · changes apply to your profile now</div>}
            <button type="button" onClick={save} disabled={!dirty || saving} className="tg-btn w-full disabled:opacity-45">
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}Save changes
            </button>
          </div>
        </BottomBar>
      </div>
    </div>
  );
}
