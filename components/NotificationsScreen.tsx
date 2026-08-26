"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BellOff, CheckCheck } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { formatRelativeTime } from "@/lib/utils";
import type { AppNotification } from "@/lib/database.types";

export function NotificationsScreen() {
  const router = useRouter();
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchNotifications = async () => {
    const res = await fetch("/api/notifications");
    if (res.status === 401) {
      router.replace("/login");
      return;
    }
    const data = await res.json();
    setNotifications(data.notifications ?? []);
    setLoading(false);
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
    if (n.link) router.push(n.link);
  };

  const markAllRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read_at: n.read_at ?? new Date().toISOString() })));
    await fetch("/api/notifications/mark-all-read", { method: "POST" });
  };

  return (
    <div className="flex flex-col gap-5 px-5 pt-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-[var(--text)]">Notifications</h1>
        {unreadCount > 0 && (
          <button
            onClick={markAllRead}
            className="flex items-center gap-1.5 text-xs font-medium text-brand-600 dark:text-brand-300"
          >
            <CheckCheck className="size-3.5" /> Mark all read
          </button>
        )}
      </div>

      <div className="flex flex-col gap-2.5">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-16 w-full rounded-2xl" />)
        ) : notifications.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-16 text-center">
            <BellOff className="size-10 text-slate-300 dark:text-slate-600" />
            <p className="text-sm text-[var(--text-muted)]">Nothing here yet.</p>
          </div>
        ) : (
          notifications.map((n) => (
            <button key={n.id} onClick={() => openNotification(n)} className="text-left">
              <Card
                className={`flex items-start gap-3 p-3.5 ${
                  !n.read_at ? "border-brand-200 bg-brand-50/50 dark:border-brand-500/30 dark:bg-brand-500/[0.06]" : ""
                }`}
              >
                {!n.read_at && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-brand-600" />}
                <div className={n.read_at ? "flex-1" : "flex-1 pl-0"}>
                  <p className="text-sm font-semibold text-[var(--text)]">{n.title}</p>
                  {n.body && <p className="mt-0.5 text-sm text-[var(--text-muted)]">{n.body}</p>}
                  <p className="mt-1 text-xs text-[var(--text-muted)]">{formatRelativeTime(n.created_at)}</p>
                </div>
              </Card>
            </button>
          ))
        )}
      </div>
    </div>
  );
}
