import { Bell } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { apiClient } from "@/lib/api";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { isTypeEnabled, loadNotifPrefs, type NotifPrefs, DEFAULT_PREFS } from "@/lib/notification-prefs";

export function NotificationsBell() {
  const { user } = useAuth();
  const [prefs, setPrefs] = useState<NotifPrefs>(DEFAULT_PREFS);

  useEffect(() => {
    setPrefs(loadNotifPrefs());
    const onChange = () => setPrefs(loadNotifPrefs());
    window.addEventListener("tuungane:notif-prefs-changed", onChange);
    return () => window.removeEventListener("tuungane:notif-prefs-changed", onChange);
  }, []);

  const queryClient = useQueryClient();

  const { data: count = 0 } = useQuery({
    queryKey: ["notifications", "bell", user?.id, prefs],
    queryFn: async () => {
      if (!user) return 0;
      try {
        const { data } = await apiClient.get("/notifications", { params: { unread: 'true' } });
        return (data?.data ?? []).filter((n: any) => isTypeEnabled(prefs, n.type)).length;
      } catch (err) {
        return 0;
      }
    },
    enabled: !!user,
  });

  useEffect(() => {
    if (!user) return;
    const channelName = `bell_changes_${user.id}_${Date.now()}_${Math.random()}`;
    const channel = supabase.channel(channelName)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${user.id}` },
        () => queryClient.invalidateQueries({ queryKey: ["notifications", "bell", user.id] })
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "notifications", filter: `user_id=eq.${user.id}` },
        () => queryClient.invalidateQueries({ queryKey: ["notifications", "bell", user.id] })
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, queryClient]);

  if (!user) return null;
  return (
    <Link to="/notifications" aria-label={count > 0 ? `Notifications, ${count} unread` : "Notifications"} className="tg-ibtn relative">
      <Bell className="h-5 w-5" />
      {count > 0 && (
        <span className="absolute -right-1 -top-1 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-orange px-1 text-[10px] font-bold text-white ring-2 ring-white">
          {count > 9 ? "9+" : count}
        </span>
      )}
    </Link>
  );
}
