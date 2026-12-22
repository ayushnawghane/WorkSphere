"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell } from "lucide-react";
import { cn } from "@/lib/utils";

export function NotificationBell({ variant = "default" }: { variant?: "default" | "glass" }) {
  const pathname = usePathname();
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    fetch("/api/notifications")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => setUnreadCount(data?.unreadCount ?? 0))
      .catch(() => setUnreadCount(0));
  }, [pathname]);

  return (
    <Link
      href="/notifications"
      aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : "Notifications"}
      className="relative inline-flex rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
    >
      {unreadCount > 0 && (
        <span className="absolute -right-0.5 -top-0.5 z-10 flex size-2.5">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-rose-400 opacity-75" />
          <span className="relative inline-flex size-2.5 rounded-full bg-white ring-2 ring-[#0D1017]" />
        </span>
      )}
      <span
        className={cn(
          "flex size-9 items-center justify-center rounded-full transition-colors",
          variant === "glass"
            ? "hero-glass-btn"
            : "bg-[#101010] text-white dark:bg-white dark:text-[#101010]"
        )}
      >
        <Bell className="size-4" strokeWidth={1.9} />
      </span>
    </Link>
  );
}
