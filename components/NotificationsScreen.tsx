"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BellOff, CheckCheck } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { useToast } from "@/components/ui/Toast";
import { formatRelativeTime } from "@/lib/utils";
import { isSafeInternalPath } from "@/lib/validation";
import type { AppNotification } from "@/lib/database.types";

export function NotificationsScreen() {
  const router = useRouter();
  const { show } = useToast();
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchNotifications = async () => {
    try {
      const res = await fetch("/api/notifications");
      if (res.status === 401) {
        router.replace("/login");
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        show(data.msg || "Could not load notifications.", "error");
        return;
      }
      setNotifications(data.notifications ?? []);
    } catch {
      show("Network error — couldn't load notifications.", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchNotifications();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const unreadCount = notifications.filter((n) => !n.read_at).length;

  const openNotification = async (n: AppNotification) => {
    if (!n.read_at) {
      setNotifications((prev) => prev.map((x) => (x.id === n.id ? { ...x, read_at: new Date().toISOString() } : x)));
      fetch(`/api/notifications/${n.id}`, { method: "PATCH" }).catch(() => {});
    }
    if (isSafeInternalPath(n.link)) router.push(n.link);
  };

  const markAllRead = async () => {
    const previous = notifications;
    const nowIso = new Date().toISOString();
    setNotifications((prev) => prev.map((n) => ({ ...n, read_at: n.read_at ?? nowIso })));
    try {
      const res = await fetch("/api/notifications/mark-all-read", { method: "POST" });
      if (!res.ok) {
        setNotifications(previous);
        show("Could not mark notifications read.", "error");
      }
    } catch {
      setNotifications(previous);
      show("Network error — please try again.", "error");
    }
  };

  return (
    <div className="flex flex-col gap-5 px-5 pt-6">
      <PageHeader
        title="Notifications"
        subtitle="Leave decisions and account updates"
        tourTarget="notifications-header"
        action={
          unreadCount > 0 ? (
            <button
              type="button"
              onClick={markAllRead}
              className="flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-700 transition-colors hover:bg-brand-100 dark:bg-brand-500/15 dark:text-brand-300"
            >
              <CheckCheck className="size-3.5" /> Mark all read
            </button>
          ) : undefined
        }
      />

      <div className="flex flex-col gap-2.5">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-16 w-full rounded-2xl" />)
        ) : notifications.length === 0 ? (
          <EmptyState
            icon={BellOff}
            title="All caught up"
            description="Notifications for leave decisions and org alerts will appear here."
          />
        ) : (
          notifications.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => openNotification(n)}
              className="block rounded-2xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
            >
              <Card
                variant="interactive"
                className={`flex items-start gap-3 p-3.5 ${
                  !n.read_at ? "border-brand-500/25 bg-brand-50/50 dark:border-brand-400/25 dark:bg-brand-500/[0.08]" : ""
                }`}
              >
                {!n.read_at && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-brand-600" />}
                <div className="flex-1">
                  <p className="text-sm font-semibold text-[var(--text)]">{n.title}</p>
                  {n.body && <p className="mt-0.5 text-sm leading-snug text-[var(--text-muted)]">{n.body}</p>}
                  <p className="mt-1 text-xs text-[var(--text-subtle)]">{formatRelativeTime(n.created_at)}</p>
                </div>
              </Card>
            </button>
          ))
        )}
      </div>
    </div>
  );
}
