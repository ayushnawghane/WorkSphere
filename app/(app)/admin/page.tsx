import Link from "next/link";
import {
  AlarmClock,
  Building2,
  MapPinned,
  Users,
  Wallet,
  ClipboardList,
  LogIn,
  CalendarDays,
  CalendarRange,
  Radio,
  Tags,
  CalendarCheck2,
  Clock,
  ChevronRight,
} from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { createClient } from "@/lib/supabase/server";
import { todayLocalDate } from "@/lib/utils";

export default async function AdminDashboardPage() {
  const supabase = await createClient();

  const [
    { count: activeEmployees },
    { count: activeBranches },
    { count: punchedInToday },
    { count: pendingLeaveRequests },
    { count: pendingCorrections },
  ] = await Promise.all([
    supabase.from("profiles").select("id", { count: "exact", head: true }).eq("is_active", true),
    supabase.from("branches").select("id", { count: "exact", head: true }).eq("is_active", true),
    supabase
      .from("attendance")
      .select("id", { count: "exact", head: true })
      .eq("attendance_date", todayLocalDate())
      .not("punch_in", "is", null),
    supabase.from("leave_requests").select("id", { count: "exact", head: true }).eq("status", "pending"),
    supabase
      .from("attendance_corrections")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending"),
  ]);

  const links = [
    { href: "/admin/live", label: "Who's in", icon: Radio, desc: "Live view of everyone right now", bg: "bg-[#4F7286]" },
    { href: "/admin/branches", label: "Branches", icon: Building2, desc: "Locations & geofences", bg: "bg-[#2F3E6E]" },
    { href: "/admin/employees", label: "Employees", icon: Users, desc: "Logins & assignments", bg: "bg-[#101010]" },
    { href: "/admin/shifts", label: "Shifts", icon: AlarmClock, desc: "Working hours & punch reminders", bg: "bg-[#8A7996]" },
    { href: "/admin/roster", label: "Roster", icon: CalendarRange, desc: "Who works when, week by week", bg: "bg-[#6B5A56]" },
    { href: "/admin/reports", label: "Reports", icon: ClipboardList, desc: "Attendance across everyone", bg: "bg-[#4F7286]" },
    { href: "/admin/payroll", label: "Payroll", icon: Wallet, desc: "Days to pay and overtime", bg: "bg-[#2F3E6E]" },
    { href: "/admin/visits", label: "Field visits", icon: MapPinned, desc: "Client visits with photo & place", bg: "bg-[#101010]" },
    { href: "/admin/holidays", label: "Holidays", icon: CalendarDays, desc: "Company holiday calendar", bg: "bg-[#8A7996]" },
    { href: "/admin/leave-types", label: "Leave Types", icon: Tags, desc: "Casual, sick, and other leave", bg: "bg-[#6B5A56]" },
    {
      href: "/admin/leave-requests",
      label: "Leave Requests",
      icon: CalendarCheck2,
      desc: "Review and approve time off",
      bg: "bg-[#8C3B46]",
      badge: pendingLeaveRequests ?? 0,
    },
    {
      href: "/admin/corrections",
      label: "Corrections",
      icon: Clock,
      desc: "Missed or wrong punches",
      bg: "bg-[#2F3E6E]",
      badge: pendingCorrections ?? 0,
    },
  ];

  const attendancePct =
    activeEmployees && activeEmployees > 0
      ? Math.round(((punchedInToday ?? 0) / activeEmployees) * 100)
      : 0;

  return (
    <div className="flex flex-col">
      {/* Dark atmospheric hero */}
      <section className="hero-surface px-5 pb-10 pt-[calc(var(--safe-top)+18px)] text-white">
        <div className="flex items-center justify-between">
          <h1
            data-tour="admin-dashboard-header"
            className="font-serif text-2xl font-bold tracking-tight text-white"
          >
            Admin
          </h1>
          <Link
            href="/home"
            className="hero-glass-btn inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium"
          >
            <LogIn className="size-3.5" /> Punch view
          </Link>
        </div>

        <div className="mt-6 flex items-baseline gap-2.5">
          <span className="font-display tabular-nums text-[42px] font-semibold leading-none tracking-tight text-white">
            {punchedInToday ?? 0}
          </span>
          <span className="font-display text-sm font-medium text-[#818283]">
            / {activeEmployees ?? 0} IN TODAY
          </span>
          <span className="ml-auto rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 font-display text-[11px] font-medium text-white">
            {attendancePct}%
          </span>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-2">
          <div className="hero-tile rounded-[14px] px-3 py-2.5">
            <p className="text-[10px] text-[#999898]">Employees</p>
            <p className="font-display tabular-nums mt-0.5 text-lg font-semibold text-white">
              {activeEmployees ?? 0}
            </p>
          </div>
          <div className="hero-tile rounded-[14px] px-3 py-2.5">
            <p className="text-[10px] text-[#999898]">Branches</p>
            <p className="font-display tabular-nums mt-0.5 text-lg font-semibold text-white">
              {activeBranches ?? 0}
            </p>
          </div>
          <div className="hero-tile rounded-[14px] px-3 py-2.5">
            <p className="text-[10px] text-[#999898]">Pending</p>
            <p className="font-display tabular-nums mt-0.5 text-lg font-semibold text-white">
              {(pendingLeaveRequests ?? 0) + (pendingCorrections ?? 0)}
            </p>
          </div>
        </div>
      </section>

      {/* Rounded-top light alabaster management list */}
      <div className="-mt-6 flex flex-col gap-2 rounded-t-[28px] bg-[var(--bg)] px-4 pt-5">
        <p className="px-1 pb-1 font-serif text-base font-bold text-[var(--text)]">
          Manage Organization
        </p>
        {links.map(({ href, label, icon: Icon, desc, bg, badge }) => (
          <Link
            key={href}
            href={href}
            className="block rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
          >
            <Card variant="interactive" className="flex items-center gap-3 p-3.5">
              <div
                className={`flex size-10 shrink-0 items-center justify-center rounded-full text-white ${bg}`}
              >
                <Icon className="size-[18px]" strokeWidth={1.85} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-[var(--text)]">{label}</p>
                <p className="truncate text-[11px] text-[var(--text-muted)]">{desc}</p>
              </div>
              {Boolean(badge) && (
                <Badge tone="danger" dot>
                  {badge}
                </Badge>
              )}
              <ChevronRight className="size-4 shrink-0 text-[var(--text-subtle)]" />
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
