import { useEffect } from "react";
import { useAuth } from "@/hooks/use-auth";
import { flushRef } from "@/lib/promote";

/** When someone who opened a promoter's link signs in, credit that promoter. */
export function PromoteRefSync() {
  const { user } = useAuth();
  useEffect(() => {
    if (user) void flushRef();
  }, [user]);
  return null;
}
