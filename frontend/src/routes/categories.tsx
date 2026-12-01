import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { categories } from "@/data/categories";
import { CATEGORY_ICONS } from "@/components/pages/services/ServicesDirectoryView";
import { MoreHorizontal } from "lucide-react";
import { LargeTitle } from "@/components/tg";

export const Route = createFileRoute("/categories")({
  staticData: { hideHeaderOnMobile: true },
  head: () => ({
    meta: [
      { title: "Service Categories — Tuungane" },
      { name: "description", content: "Browse all service categories and find verified service providers across Uganda." },
    ],
  }),
  component: CategoriesPage,
});

const TINTS = [
  { bg: "#FFF1E8", fg: "#C2410C" },
  { bg: "#EEF2F8", fg: "#0B1F3A" },
  { bg: "#EAF6EE", fg: "#15803D" },
];

const totalTypes = categories.reduce((n, c) => n + c.subcategories.length, 0);

function CategoriesPage() {
  const [term, setTerm] = useState("");
  const list = useMemo(() => {
    const t = term.trim().toLowerCase();
    if (!t) return categories;
    return categories.filter(
      (c) =>
        c.name.toLowerCase().includes(t) ||
        (c.blurb || "").toLowerCase().includes(t) ||
        c.subcategories.some((s) => s.toLowerCase().includes(t)),
    );
  }, [term]);

  return (
    <div className="min-h-screen bg-background pb-8">
      <div className="mx-auto w-full max-w-[1240px] md:px-2 md:pt-8">
        <div className="flex flex-col gap-3 pt-5 md:pt-0">
          <LargeTitle>Categories</LargeTitle>
          <div className="px-4 md:max-w-[520px]">
            <label className="tg-search">
              <Search className="h-[18px] w-[18px]" />
              <input value={term} onChange={(e) => setTerm(e.target.value)} placeholder={`Search ${Math.floor(totalTypes / 10) * 10}+ service types`} aria-label="Search categories" />
            </label>
          </div>
        </div>

        {list.length === 0 ? (
          <div className="px-4 pt-6">
            <div className="tg-card px-4 py-8 text-center">
              <div className="text-[16px] font-semibold text-navy">No categories match “{term}”</div>
              <button className="mt-3 text-[15px] font-semibold text-orange-ink" onClick={() => setTerm("")}>Clear search</button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 px-4 py-[18px] md:grid-cols-4 md:gap-4">
            {list.map((c, i) => {
              const Icon = CATEGORY_ICONS[c.icon] || MoreHorizontal;
              const tint = TINTS[i % TINTS.length];
              return (
                <Link
                  key={c.slug}
                  to="/categories/$slug"
                  params={{ slug: c.slug }}
                  className="flex min-h-[110px] flex-col gap-2.5 rounded-[18px] bg-white p-3.5 text-inherit transition-transform active:scale-[0.98] md:min-h-[150px] md:p-5"
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl" style={{ background: tint.bg, color: tint.fg }}>
                    <Icon className="h-[22px] w-[22px]" />
                  </span>
                  <span className="text-[15px] font-semibold leading-tight tracking-[-0.01em] md:text-[17px]">{c.name}</span>
                  <span className="mt-auto text-[13px] text-muted-foreground">
                    {c.subcategories.length} {c.subcategories.length === 1 ? "service" : "services"}
                  </span>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
