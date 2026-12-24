"use client";

import { useCallback, useEffect, useState } from "react";
import { Users } from "lucide-react";
import { BOARD_GROUPS, BoardRow } from "@/components/board/BoardRow";
import { BranchSearch, matchesFilter } from "@/components/ui/BranchSearch";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Skeleton } from "@/components/ui/Skeleton";
import { cn, formatTime } from "@/lib/utils";
import type { BoardEntry, BoardStatus } from "@/lib/day-board";

const REFRESH_MS = 30_000;

export function LiveBoard() {
  const [people, setPeople] = useState<BoardEntry[] | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<BoardStatus | null>(null);
  const [filter, setFilter] = useState({ search: "", branchId: "" });

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/live", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.msg);
      setPeople(data.people);
      setUpdatedAt(new Date().toISOString());
      setError(null);
    } catch (err) {
      // What is on screen stays, with its time, so nobody reads old data as current.
      setError(err instanceof TypeError || !(err instanceof Error) ? "Could not refresh" : err.message);
    }
  }, []);

  useEffect(() => {
    load();
    const refresh = () => {
      if (document.visibilityState === "visible") load();
    };
    const timer = setInterval(refresh, REFRESH_MS);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [load]);

  const matching = (people ?? []).filter((p) => matchesFilter(p, filter));
  const groups = BOARD_GROUPS.map((g) => ({ ...g, people: matching.filter((p) => p.status === g.status) }));
  const shown = groups.filter((g) => g.people.length > 0 && (!status || g.status === status));

  return (
    <div className="flex flex-col gap-4 px-5 pt-6">
      <PageHeader
        title="Who's in"
        subtitle={updatedAt ? `Updated ${formatTime(updatedAt)}. Refreshes by itself.` : undefined}
        backHref="/admin"
        tourTarget="admin-live-header"
      />
      {error && (
        <p role="status" className="text-xs font-medium text-rose-600 dark:text-rose-400">
          {error}. Trying again shortly.
        </p>
      )}

      <div className="grid grid-cols-3 gap-2">
        {groups.map((g) => (
          <button
            key={g.status}
            type="button"
            aria-pressed={status === g.status}
            onClick={() => setStatus(status === g.status ? null : g.status)}
            className={cn(
              "rounded-2xl px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
              status === g.status
                ? "bg-brand-600 text-white dark:bg-white dark:text-[#101010]"
                : "bg-[var(--bg-elevated)] text-[var(--text)] shadow-soft"
            )}
          >
            <span className="block text-[11px] opacity-70">{g.label}</span>
            <span className="font-display tabular-nums mt-0.5 block text-xl font-semibold leading-none">
              {people ? g.people.length : "–"}
            </span>
          </button>
        ))}
      </div>

      {people && people.length > 5 && <BranchSearch people={people} value={filter} onChange={setFilter} />}

      {!people ? (
        !error && Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-16 w-full rounded-2xl" />)
      ) : shown.length === 0 ? (
        <EmptyState
          icon={Users}
          title="Nobody here"
          description={status || filter.search || filter.branchId ? "Try another filter." : undefined}
        />
      ) : (
        shown.map((g) => (
          <section key={g.status} className="flex flex-col gap-2">
            <h2 className="px-1 font-serif text-base font-bold text-[var(--text)]">
              {g.label} ({g.people.length})
            </h2>
            {g.people.map((p) => (
              <BoardRow key={p.user_id} person={p} />
            ))}
          </section>
        ))
      )}
    </div>
  );
}
