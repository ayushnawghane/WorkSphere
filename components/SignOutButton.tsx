"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { unsubscribeFromPush } from "@/lib/push-client";
import { Button } from "@/components/ui/Button";

export function SignOutButton({
  variant = "secondary",
  fullWidth = false,
  className,
}: {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  fullWidth?: boolean;
  className?: string;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  const signOut = async () => {
    setLoading(true);
    try {
      await unsubscribeFromPush();
    } catch {
      // Best-effort cleanup on sign-out.
    }
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace("/login");
    router.refresh();
  };

  return (
    <Button
      variant={variant}
      fullWidth={fullWidth}
      loading={loading}
      onClick={signOut}
      className={className}
    >
      <LogOut className="size-4" /> Sign out
    </Button>
  );
}
