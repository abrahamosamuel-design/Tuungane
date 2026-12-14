import { useEffect, useState } from "react";
import { Heart } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "sonner";
import { useAuthGate } from "@/components/RequireAuthDialog";

export function SaveButton({ providerUserId, variant = "icon" }: { providerUserId: string; variant?: "icon" | "full" }) {
  const { user } = useAuth();
  const { requireAuth } = useAuthGate();
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const qc = useQueryClient();

  useEffect(() => {
    if (!user) { setSaved(false); return; }
    (async () => {
      try {
        const { data } = await apiClient<{ data: { saved: boolean } }>(`/social/saved_providers/${providerUserId}`);
        setSaved(data?.saved || false);
      } catch (err) {
        console.error("Failed to load saved status", err);
      }
    })();
  }, [user, providerUserId]);

  const toggle = async () => {
    if (!user) {
      requireAuth(undefined, {
        title: "Sign in to save providers",
        message: "Create a free Tuungane account to keep a shortlist of providers you like.",
      });
      return;
    }
    if (user.id === providerUserId) { toast.info("You can't save your own profile"); return; }
    setBusy(true);
    
    try {
      const { saved: newStatus } = await apiClient<{ saved: boolean }>(`/social/saved_providers/toggle`, {
        method: 'POST',
        body: JSON.stringify({ provider_user_id: providerUserId })
      });
      
      setSaved(newStatus);
      qc.invalidateQueries({ queryKey: ["saved-ids"] });
      qc.invalidateQueries({ queryKey: ["saved-list"] });
      if (newStatus) {
        toast.success("Saved", { description: "Find them under Profile › Saved." });
      } else {
        toast.success("Removed from saved");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to toggle saved status");
    } finally {
      setBusy(false);
    }
  };

  if (variant === "full") {
    return (
      <button onClick={toggle} disabled={busy} className={`inline-flex items-center gap-2 rounded-full border px-3 py-2 text-xs font-semibold transition ${saved ? "border-orange bg-orange/10 text-orange" : "border-border text-navy hover:border-orange"}`}>
        <Heart className={`h-3.5 w-3.5 ${saved ? "fill-orange" : ""}`} /> {saved ? "Saved" : "Save"}
      </button>
    );
  }
  return (
    <button onClick={toggle} disabled={busy} data-icon-only={true} aria-label={saved ? "Remove from saved" : "Save provider"} aria-pressed={saved} title={saved ? "Saved" : "Save provider"}
      className={`inline-flex aspect-square h-9 w-9 shrink-0 items-center justify-center rounded-full p-0 transition ${saved ? "bg-orange-soft text-[#E8590C]" : "bg-white text-navy shadow-[0_0_0_0.5px_rgba(60,60,67,0.3)] hover:text-[#E8590C]"}`}>
      <Heart className={`h-[18px] w-[18px] ${saved ? "fill-[#E8590C]" : ""}`} />
    </button>
  );
}
