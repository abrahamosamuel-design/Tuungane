import { Link } from "@tanstack/react-router";
import { Wordmark } from "@/components/tg";

const COLS: { title: string; links: { label: string; to: string }[] }[] = [
  { title: "Platform", links: [
    { label: "Services", to: "/services" },
    { label: "Categories", to: "/categories" },
    { label: "Community feed", to: "/feed" },
    { label: "Official updates", to: "/official" },
  ] },
  { title: "Company", links: [
    { label: "About us", to: "/about" },
    { label: "Contact", to: "/contact" },
    { label: "Trust & safety", to: "/trust" },
  ] },
  { title: "Resources", links: [
    { label: "Property maintenance in Kampala", to: "/guides/property-maintenance-kampala" },
    { label: "Terms", to: "/terms" },
  ] },
];

export function Footer() {
  return (
    <footer className="border-t-[0.5px] border-[rgba(60,60,67,0.16)] bg-white pb-8 md:pb-0">
      <div className="mx-auto flex max-w-[1240px] flex-wrap justify-between gap-10 px-6 py-10">
        <div className="flex-[1_1_260px]">
          <Wordmark size={22} />
          <p className="mt-2 text-[14px] font-semibold text-[#166534]">Connect to Opportunity</p>
          <p className="mt-3 max-w-sm text-[13px] leading-relaxed text-muted-foreground">
            Tuungane connects people with trusted local service providers across Uganda.
          </p>
        </div>
        {COLS.map((c) => (
          <div key={c.title} className="flex flex-col gap-2 text-[14px]">
            <span className="font-bold text-navy">{c.title}</span>
            {c.links.map((l) => (
              <Link key={l.to} to={l.to as never} className="text-[#3A3F47] hover:text-orange-ink">{l.label}</Link>
            ))}
          </div>
        ))}
      </div>
      <div className="mx-auto flex max-w-[1240px] flex-col gap-1 border-t-[0.5px] border-[rgba(60,60,67,0.12)] px-6 py-5 text-[12px] text-muted-foreground sm:flex-row sm:justify-between">
        <p>© {new Date().getFullYear()} Tuungane. All rights reserved.</p>
        <p>Made with care in Uganda.</p>
      </div>
    </footer>
  );
}
