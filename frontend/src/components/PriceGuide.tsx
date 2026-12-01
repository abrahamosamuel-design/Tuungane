import { Coins, Pencil } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  formatPriceGuideLong,
  formatPriceGuideShort,
  hasPriceGuide,
  type PriceGuide,
} from "@/lib/price-guide";

const DISCLAIMER =
  "Final price may depend on job size, location, materials, and inspection.";

/** Profile-page card: clear, mobile-first, navy/orange. */
export function PriceGuideCard({
  guide,
  className,
  onEdit,
}: {
  guide: PriceGuide | null | undefined;
  className?: string;
  onEdit?: () => void;
}) {
  if (!hasPriceGuide(guide)) return null;
  const main = formatPriceGuideLong(guide)!;
  return (
    <div
      className={cn(
        "relative rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-card)]",
        className,
      )}
    >
      {onEdit && (
        <button
          type="button"
          onClick={onEdit}
          aria-label="Edit price guide"
          className="absolute right-3 top-3 inline-flex h-8 w-8 items-center justify-center rounded-full bg-muted text-muted-foreground transition hover:bg-orange/10 hover:text-orange"
        >
          <Pencil className="h-3.5 w-3.5" />
        </button>
      )}
      <div className="flex items-start gap-3 pr-8">
        <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-orange/10 text-orange">
          <Coins className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Price Guide
          </p>
          <p className="mt-0.5 font-display text-lg font-bold leading-tight text-orange">
            {main}
          </p>
          {guide?.price_note ? (
            (() => {
              if (guide.price_note.trim().startsWith("[")) {
                try {
                  const pkgs = JSON.parse(guide.price_note);
                  if (Array.isArray(pkgs) && pkgs.length > 0) {
                    return (
                      <div className="mt-2 space-y-1.5">
                        {pkgs.map((pkg: any, idx: number) => (
                          <div key={idx} className="flex items-center justify-between gap-2 rounded-lg bg-muted/40 px-2.5 py-1.5 text-xs">
                            <span className="text-navy font-medium">{pkg.details}</span>
                            <span className="font-bold text-orange shrink-0">UGX {Number(pkg.price || 0).toLocaleString()}</span>
                          </div>
                        ))}
                      </div>
                    );
                  }
                } catch {
                  // fallback
                }
              }
              return <p className="mt-1 text-xs text-muted-foreground">{guide.price_note}</p>;
            })()
          ) : (
            <p className="mt-1 text-xs text-muted-foreground">{DISCLAIMER}</p>
          )}
        </div>
      </div>
    </div>
  );
}

/** Tiny chip for provider cards / lists. */
export function PriceGuideChip({
  guide,
  className,
}: {
  guide: PriceGuide | null | undefined;
  className?: string;
}) {
  const text = formatPriceGuideShort(guide);
  if (!text) return null;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full bg-orange/10 px-2 py-0.5 text-[11px] font-semibold text-orange",
        className,
      )}
      title="Price guide — final price may vary"
    >
      <Coins className="h-3 w-3" />
      {text}
    </span>
  );
}

/** Owner-only nudge when the price guide is empty. */
export function PriceGuideEmptyOwner({ onAdd }: { onAdd: () => void }) {
  return (
    <div className="rounded-2xl border border-dashed border-orange/40 bg-orange/5 p-4">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-orange/15 text-orange">
          <Coins className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-navy">Add your price guide</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Customers are more likely to contact providers who show clear pricing. This is a guide,
            not a final quote.
          </p>
          <button
            type="button"
            onClick={onAdd}
            className="mt-3 rounded-full bg-orange px-4 py-1.5 text-xs font-semibold text-orange-foreground hover:brightness-110"
          >
            Add price guide
          </button>
        </div>
      </div>
    </div>
  );
}

/** Public-facing soft empty for non-owners. Used sparingly. */
export function PriceGuideEmptyPublic() {
  return (
    <div className="rounded-2xl border border-border bg-card p-4 text-sm">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        Price Guide
      </p>
      <p className="mt-1 text-foreground/80">Contact provider for pricing.</p>
    </div>
  );
}
