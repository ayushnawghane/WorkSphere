"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarCheck2, CalendarRange, ChevronRight, ClipboardList, Clock, MapPinned } from "lucide-react";
import { BoardRow } from "@/components/board/BoardRow";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/Toast";
import type { BoardEntry } from "@/lib/day-board";

interface TeamToday {
  people: BoardEntry[];
  pendingLeave: number;
  pendingCorrections: number;
}

export function TeamScreen() {
  const { show } = useToast();
  const [data, setData] = useState<TeamToday | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/team/today")
      .then(async (res) => {
        const body = await res.json();
        if (!res.ok) throw new Error(body.msg);
        setData(body);
      })
      .catch((err) => show((err instanceof Error && err.message) || "Could not load your team.", "error"))
      .finally(() => setLoading(false));
  }, [show]);

  const people = data?.people ?? [];
  const inToday = people.filter((p) => p.punch_in).length;

  const links = [
    {
      href: "/team/leave-requests",
      label: "Leave requests",
      desc: "Approve or reject time off",
      icon: CalendarCheck2,
      bg: "bg-[#8C3B46]",
      count: data?.pendingLeave,
    },
    {
      href: "/team/corrections",
      label: "Corrections",
      desc: "Missed or wrong punches",
      icon: Clock,
      bg: "bg-[#2F3E6E]",
      count: data?.pendingCorrections,
    },
    {
      href: "/team/roster",
      label: "Roster",
      desc: "Shifts and days off",
      icon: CalendarRange,
      bg: "bg-[#6B5A56]",
    },
    {
      href: "/team/attendance",
      label: "Attendance",
      desc: "Your team, month by month",
      icon: ClipboardList,
      bg: "bg-[#4F7286]",
    },
    {
      href: "/team/visits",
      label: "Field visits",
      desc: "Client visits with photo and place",
      icon: MapPinned,
      bg: "bg-[#101010]",
    },
  ];

  return (
    <div className="flex flex-col">
      <section className="hero-surface px-5 pb-10 pt-[calc(var(--safe-top)+18px)] text-white">
        <h1 data-tour="team-header" className="font-serif text-2xl font-bold tracking-tight text-white">
          Team
        </h1>
        <div className="mt-6 flex items-baseline gap-2.5">
          <span className="font-display tabular-nums text-[42px] font-semibold leading-none tracking-tight text-white">
            {loading ? "–" : inToday}
          </span>
          <span className="font-display text-sm font-medium text-[#B8B8B8]">/ {people.length} in today</span>
        </div>
      </section>

      <div className="-mt-6 flex flex-col gap-2 rounded-t-[28px] bg-[var(--bg)] px-4 pt-5">
        {links.map(({ href, label, desc, icon: Icon, bg, count }) => (
          <Link
            key={href}
            href={href}
            className="block rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
          >
            <Card variant="interactive" className="flex items-center gap-3 p-3.5">
              <div className={`flex size-10 shrink-0 items-center justify-center rounded-full text-white ${bg}`}>
                <Icon className="size-[18px]" strokeWidth={1.85} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-[var(--text)]">{label}</p>
                <p className="truncate text-[11px] text-[var(--text-muted)]">{desc}</p>
              </div>
              {Boolean(count) && (
                <Badge tone="danger" dot>
                  {count}
                </Badge>
              )}
              <ChevronRight className="size-4 shrink-0 text-[var(--text-subtle)]" />
            </Card>
          </Link>
        ))}

        <h2 className="px-1 pb-1 pt-4 font-serif text-base font-bold text-[var(--text)]">Today</h2>
        {loading
          ? Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-16 w-full rounded-2xl" />)
          : people.map((person) => <BoardRow key={person.user_id} person={person} />)}
      </div>
    </div>
  );
}
