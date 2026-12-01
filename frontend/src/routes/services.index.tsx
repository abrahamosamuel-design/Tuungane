import { createFileRoute } from "@tanstack/react-router";
import { ServicesDirectoryView } from "@/components/pages/services/ServicesDirectoryView";

export const Route = createFileRoute("/services/")({
  staticData: { hideHeaderOnMobile: true },
  head: () => ({
    meta: [
      { title: "All services — Tuungane" },
      { name: "description", content: "Discover verified service providers across Uganda." },
    ],
  }),
  component: AllServicesPage,
});

function AllServicesPage() {
  return <ServicesDirectoryView mode="all" />;
}
