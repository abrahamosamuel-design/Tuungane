import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { apiClient } from "@/lib/api";
import { Wordmark } from "@/components/tg";
import { rememberRef } from "@/lib/promote";

export const Route = createFileRoute("/r/$code")({
  staticData: { hideHeaderOnMobile: true, hideBottomNav: true, hideBottomNavOnMobile: true, hideFooter: true },
  head: () => ({ meta: [{ title: "Opening… — Tuungane" }, { name: "robots", content: "noindex" }] }),
  component: AffiliateRedirect,
});

// Only follow internal paths or https URLs — never javascript:/data: etc.
function safeDestination(dest: string | undefined | null) {
  if (!dest) return "/";
  if (dest.startsWith("/") && !dest.startsWith("//")) return dest;
  try {
    const u = new URL(dest);
    return u.protocol === "https:" ? u.toString() : "/";
  } catch {
    return "/";
  }
}

function AffiliateRedirect() {
  const { code } = Route.useParams();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // Promote & Earn link?
      try {
        const pe = await apiClient.post<{ data: { service_id: string | null; status: string } }>(`/promote/visit/${encodeURIComponent(code)}`);
        if (!cancelled && pe?.data) {
          rememberRef(code); // credited to the promoter if they sign in later
          window.location.replace(pe.data.service_id ? `/service/${pe.data.service_id}` : "/");
          return;
        }
      } catch {
        /* not a Promote & Earn link — try the older affiliate links */
      }
      try {
        const res = await apiClient.post<{ data: { destination: string } }>(`/affiliate/click/${encodeURIComponent(code)}`, {
          referrer: document.referrer || null,
        });
        if (!cancelled) window.location.replace(safeDestination(res.data?.destination));
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => { cancelled = true; };
  }, [code]);

  return (
    <div className="grid min-h-screen place-items-center bg-background px-6 text-center">
      <div className="flex flex-col items-center gap-4">
        <Wordmark size={26} />
        {failed ? (
          <>
            <div className="text-[17px] font-semibold text-navy">This link isn’t available anymore</div>
            <Link to="/" className="tg-btn h-11 px-5 text-[15px]">Go to Tuungane</Link>
          </>
        ) : (
          <div className="flex items-center gap-2 text-[15px] text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Opening…</div>
        )}
      </div>
    </div>
  );
}
