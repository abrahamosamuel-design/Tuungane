import { createFileRoute, redirect } from "@tanstack/react-router";

/**
 * The old all-in-one "/me" page has been replaced by the Profile screen and its
 * sub-pages. Old links and bookmarks still land here, so send them to the new place:
 *   /me?tab=credits  → /me/credits (Buy credits)
 *   /me?tab=settings → /me/edit    (Edit profile)
 *   /me              → /u/<your id> (Profile)
 */
export const Route = createFileRoute("/_authenticated/me")({
  validateSearch: (search: Record<string, unknown>): { tab?: "credits" | "settings" } =>
    search.tab === "credits" || search.tab === "settings" ? { tab: search.tab } : {},
  beforeLoad: ({ search, context }) => {
    if (search.tab === "credits") throw redirect({ to: "/me/credits" });
    if (search.tab === "settings") throw redirect({ to: "/me/edit" });
    const uid = (context as { user?: { id?: string } }).user?.id;
    throw redirect(uid ? { to: "/u/$id", params: { id: uid } } : { to: "/" });
  },
  component: () => null,
});
