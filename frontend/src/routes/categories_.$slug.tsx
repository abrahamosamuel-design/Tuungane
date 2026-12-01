import { createFileRoute } from "@tanstack/react-router";
import { ServicesDirectoryView } from "@/components/pages/services/ServicesDirectoryView";
import { getCategory } from "@/data/categories";

export const Route = createFileRoute("/categories_/$slug")({
  staticData: { hideHeaderOnMobile: true, hideBottomNavOnMobile: true },
  head: ({ params }) => {
    const c = getCategory(params.slug);
    const name = c?.name || "Services";
    return {
      meta: [
        { title: `${name} — Tuungane` },
        { name: "description", content: c?.blurb || `Find verified ${name.toLowerCase()} providers across Uganda.` },
      ],
    };
  },
  component: CategoryPage,
});

function CategoryPage() {
  const { slug } = Route.useParams();
  return <ServicesDirectoryView mode="category" categorySlug={slug} />;
}
