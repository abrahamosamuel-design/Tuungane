/**
 * Tuungane design-system primitives (Apple-style redesign).
 * Small, composable building blocks shared by every redesigned screen.
 */
import { Link } from "@tanstack/react-router";
import type { ReactNode, ButtonHTMLAttributes } from "react";
import { ChevronLeft, ChevronRight, Check } from "lucide-react";
import { cn } from "@/lib/utils";

/* ---------- Page scaffolding ---------- */

export function PageContainer({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("mx-auto w-full max-w-[1240px] px-4 md:px-6", className)}>{children}</div>;
}

export function BackBar({
  to,
  label,
  onBack,
  right,
}: {
  to?: string;
  label: string;
  onBack?: () => void;
  right?: ReactNode;
}) {
  const inner = (
    <>
      <ChevronLeft className="h-6 w-6" strokeWidth={2.2} />
      {label}
    </>
  );
  return (
    <div className="flex h-[52px] items-center justify-between px-2 pt-2">
      {onBack ? (
        <button type="button" onClick={onBack} className="flex h-11 items-center px-2 text-[17px] text-orange-ink">
          {inner}
        </button>
      ) : (
        <Link to={(to || "/") as never} className="flex h-11 items-center px-2 text-[17px] text-orange-ink">
          {inner}
        </Link>
      )}
      {right ? <div className="flex items-center gap-2 pr-2">{right}</div> : null}
    </div>
  );
}

export function LargeTitle({
  children,
  sub,
  right,
  className,
}: {
  children: ReactNode;
  sub?: ReactNode;
  right?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-end justify-between gap-3 px-4 pt-1", className)}>
      <div className="min-w-0">
        <h1 className="tg-title">{children}</h1>
        {sub ? <p className="mt-1 text-[15px] text-muted-foreground">{sub}</p> : null}
      </div>
      {right}
    </div>
  );
}

export function SectionHeader({
  title,
  sub,
  action,
  className,
}: {
  title: ReactNode;
  sub?: ReactNode;
  action?: { label: string; to?: string; onClick?: () => void };
  className?: string;
}) {
  return (
    <div className={cn("px-4 pb-2 pt-6", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="tg-h2">{title}</h2>
        {action ? (
          action.to ? (
            <Link to={action.to as never} className="text-[15px] font-medium text-orange-ink">
              {action.label}
            </Link>
          ) : (
            <button type="button" onClick={action.onClick} className="text-[15px] font-medium text-orange-ink">
              {action.label}
            </button>
          )
        ) : null}
      </div>
      {sub ? <p className="mt-0.5 text-[13px] text-muted-foreground">{sub}</p> : null}
    </div>
  );
}

/* ---------- Chips & pills ---------- */

export function Chip({
  active,
  children,
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean }) {
  return (
    <button type="button" data-active={active ? "true" : "false"} aria-pressed={!!active} className={cn("tg-chip", className)} {...rest}>
      {children}
    </button>
  );
}

export function ChipRow({ children, wrap, className }: { children: ReactNode; wrap?: boolean; className?: string }) {
  return (
    <div
      className={cn(
        "flex gap-2 px-4",
        wrap ? "flex-wrap" : "scrollbar-none overflow-x-auto pb-0.5",
        className,
      )}
    >
      {children}
    </div>
  );
}

const PILL_TONES = {
  green: "bg-green-soft text-[#166534]",
  orange: "bg-orange-soft text-[#9A3412]",
  navy: "bg-[#EEF2F8] text-navy",
  red: "bg-[#FDECEC] text-[#B42318]",
  amber: "bg-[#FFF4D6] text-[#854D0E]",
  gray: "bg-[#F3F4F6] text-[#3A3F47]",
  purple: "bg-[#F3E8FF] text-[#6B21A8]",
} as const;
export type PillTone = keyof typeof PILL_TONES;

export function Pill({ tone = "gray", children, className }: { tone?: PillTone; children: ReactNode; className?: string }) {
  return <span className={cn("tg-pill", PILL_TONES[tone], className)}>{children}</span>;
}

/* ---------- Cards & lists ---------- */

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("tg-card", className)}>{children}</div>;
}

export function GroupList({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("tg-card overflow-hidden divide-y-[0.5px] divide-[rgba(60,60,67,0.14)]", className)}>{children}</div>;
}

export function ListRow({
  icon,
  iconBg,
  label,
  sub,
  value,
  badge,
  to,
  onClick,
  chevron = true,
}: {
  icon?: ReactNode;
  iconBg?: string;
  label: ReactNode;
  sub?: ReactNode;
  value?: ReactNode;
  badge?: number;
  to?: string;
  onClick?: () => void;
  chevron?: boolean;
}) {
  const body = (
    <>
      {icon ? (
        <span className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-lg text-white" style={{ background: iconBg || "var(--navy)" }}>
          {icon}
        </span>
      ) : null}
      <span className="min-w-0 flex-1 text-left">
        <span className="block text-[16px] text-[#1C1C1E]">{label}</span>
        {sub ? <span className="block text-[13px] text-muted-foreground">{sub}</span> : null}
      </span>
      {value != null ? <span className="text-[15px] text-muted-foreground">{value}</span> : null}
      {badge ? (
        <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-orange px-1.5 text-[12px] font-bold text-white">{badge}</span>
      ) : null}
      {chevron ? <ChevronRight className="h-4 w-4 text-[#A1A1AA]" /> : null}
    </>
  );
  if (to) {
    return (
      <Link to={to as never} className="tg-row hover:bg-black/[0.02]">
        {body}
      </Link>
    );
  }
  return (
    <button type="button" onClick={onClick} className="tg-row w-full hover:bg-black/[0.02]">
      {body}
    </button>
  );
}

/* ---------- Controls ---------- */

export function Switch({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative h-[31px] w-[51px] shrink-0 rounded-full transition-colors duration-200 disabled:opacity-50",
        checked ? "bg-green" : "bg-[#E4E4EA]",
      )}
    >
      <span
        className={cn(
          "absolute top-[2px] h-[27px] w-[27px] rounded-full bg-white shadow-[0_2px_4px_rgba(0,0,0,0.2)] transition-[left] duration-200",
          checked ? "left-[22px]" : "left-[2px]",
        )}
      />
    </button>
  );
}

export function RadioDot({ checked }: { checked: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "box-border h-[22px] w-[22px] shrink-0 rounded-full bg-white transition-all",
        checked ? "border-[7px] border-orange-ink" : "border-2 border-[rgba(60,60,67,0.3)]",
      )}
    />
  );
}

export function RadioList<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: ReactNode; hint?: ReactNode; right?: ReactNode }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <GroupList>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onChange(o.value)}
          className={cn("flex w-full items-start gap-3 p-[14px] text-left", o.value === value && "bg-[#FFF8F3]")}
        >
          <RadioDot checked={o.value === value} />
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold text-[#1C1C1E]">{o.label}</span>
            {o.hint ? <span className="mt-0.5 block text-[13px] leading-snug text-muted-foreground">{o.hint}</span> : null}
          </span>
          {o.right}
        </button>
      ))}
    </GroupList>
  );
}

/* ---------- People ---------- */

const AVATAR_COLORS = ["#0B1F3A", "#15803D", "#E8590C", "#7C3AED", "#0369A1", "#B45309", "#BE185D", "#475569"];

export function initialsOf(name?: string | null) {
  const n = (name || "").replace(/[^A-Za-z\s]/g, " ").trim();
  if (!n) return "•";
  return n
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}

export function colorFor(seed?: string | null) {
  const s = seed || "x";
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}

export function Avatar({
  name,
  src,
  size = 40,
  className,
}: {
  name?: string | null;
  src?: string | null;
  size?: number;
  className?: string;
}) {
  if (src) {
    return (
      <img
        src={src}
        alt=""
        className={cn("shrink-0 rounded-full object-cover", className)}
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      aria-hidden
      className={cn("flex shrink-0 items-center justify-center rounded-full font-bold text-white", className)}
      style={{ width: size, height: size, background: colorFor(name), fontSize: Math.max(11, Math.round(size * 0.34)) }}
    >
      {initialsOf(name)}
    </span>
  );
}

/* ---------- Bars & states ---------- */

/** Floating translucent action bar. Fixed on mobile, inline on desktop. */
export function BottomBar({ children, className, desktopInline = true }: { children: ReactNode; className?: string; desktopInline?: boolean }) {
  return (
    <>
      <div className="h-[96px] md:hidden" aria-hidden />
      <div
        className={cn(
          "tg-glass fixed inset-x-0 bottom-0 z-40 border-t-[0.5px] border-[rgba(60,60,67,0.2)] px-4 pb-[calc(12px+env(safe-area-inset-bottom))] pt-3",
          desktopInline && "md:static md:z-auto md:mt-6 md:border-0 md:bg-transparent md:p-0 md:backdrop-blur-none",
          className,
        )}
      >
        <div className="mx-auto flex w-full max-w-[640px] gap-2">{children}</div>
      </div>
    </>
  );
}

export function Toast({ children, tone = "green" }: { children: ReactNode; tone?: "green" | "red" }) {
  return (
    <div
      role="status"
      className={cn(
        "flex items-center gap-2 rounded-xl px-3 py-2.5 text-[14px] font-semibold",
        tone === "green" ? "bg-green-soft text-[#166534]" : "bg-[#FDECEC] text-[#B42318]",
      )}
    >
      {tone === "green" ? <Check className="h-4 w-4" strokeWidth={2.5} /> : null}
      {children}
    </div>
  );
}

export function EmptyCard({ title, sub, action }: { title: string; sub?: string; action?: ReactNode }) {
  return (
    <div className="tg-card px-4 py-8 text-center">
      <div className="text-[16px] font-semibold text-navy">{title}</div>
      {sub ? <div className="mt-1 text-[13px] text-muted-foreground">{sub}</div> : null}
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  );
}

export function SkeletonBlock({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-2xl bg-black/[0.06]", className)} />;
}

export function StatTile({ label, value, tone = "navy", icon }: { label: ReactNode; value: ReactNode; tone?: "navy" | "green"; icon?: ReactNode }) {
  return (
    <div className="tg-card p-3">
      <div className="flex items-center gap-1 text-[12px] text-muted-foreground">
        {icon}
        {label}
      </div>
      <div className={cn("mt-0.5 text-[22px] font-bold tracking-tight", tone === "green" ? "text-[#166534]" : "text-navy")}>{value}</div>
    </div>
  );
}

/** Tuungane wordmark used in headers. */
export function Wordmark({ size = 22, ring = "#fff" }: { size?: number; ring?: string }) {
  const dot = Math.round(size * 1.35);
  return (
    <span className="flex items-center gap-2 font-extrabold tracking-[-0.03em]" style={{ fontSize: size }}>
      <span
        aria-hidden
        className="rounded-full"
        style={{
          width: dot,
          height: dot,
          background: "conic-gradient(from 200deg, #E8590C 0 55%, #0B1F3A 55% 100%)",
          boxShadow: `inset 0 0 0 ${Math.round(dot * 0.23)}px ${ring}`,
        }}
      />
      <span>
        <span className="text-[#D9480F]">Tuun</span>
        <span className="text-navy">gane</span>
      </span>
    </span>
  );
}
