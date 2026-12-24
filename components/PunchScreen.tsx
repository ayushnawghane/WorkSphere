"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  LogIn,
  LogOut,
  CheckCircle2,
  MapPin,
  MapPinned,
  Loader2,
  PartyPopper,
  CalendarOff,
  History,
  HelpCircle,
  User,
  Camera,
  ChevronRight,
} from "lucide-react";
import { CameraCapture } from "@/components/CameraCapture";
import { NotificationBell } from "@/components/NotificationBell";
import { ThemeToggle } from "@/components/ThemeToggle";
import { ShiftCard, type ShiftDay, type UpcomingDay } from "@/components/ShiftCard";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { Badge } from "@/components/ui/Badge";
import { useToast } from "@/components/ui/Toast";
import { getCurrentPosition, type Coords } from "@/lib/geo";
import { formatTime } from "@/lib/utils";
import type { Attendance, Branch, Profile } from "@/lib/database.types";

export function PunchScreen() {
  const router = useRouter();
  const { show } = useToast();

  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [branch, setBranch] = useState<Branch | null>(null);
  const [attendance, setAttendance] = useState<Attendance | null>(null);
  const [shift, setShift] = useState<ShiftDay | null>(null);
  const [upcoming, setUpcoming] = useState<UpcomingDay[]>([]);
  const [holidayToday, setHolidayToday] = useState<string | null>(null);
  const [leaveToday, setLeaveToday] = useState<{ leaveTypeName: string; isHalfDay: boolean } | null>(null);

  const [now, setNow] = useState<Date | null>(null);
  const [locating, setLocating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [pendingCoords, setPendingCoords] = useState<Coords | null>(null);

  useEffect(() => {
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const fetchToday = async () => {
    try {
      const res = await fetch("/api/attendance/today");
      if (res.status === 401) {
        router.replace("/login");
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        show(data.msg || "Could not load today's attendance.", "error");
        return;
      }
      setProfile(data.profile ?? null);
      setBranch(data.branch ?? null);
      setAttendance(data.attendance ?? null);
      setShift(data.shift ?? null);
      setUpcoming(data.upcoming ?? []);
      setHolidayToday(data.holidayToday ?? null);
      setLeaveToday(data.leaveToday ?? null);
    } catch {
      show("Network error — couldn't load attendance.", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchToday();
    // The app is often left open between shifts, so catch up on return.
    const refresh = () => {
      if (document.visibilityState === "visible") fetchToday();
    };
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const punchedInOnly = Boolean(attendance?.punch_in && !attendance?.punch_out);
  const doneForToday = Boolean(attendance?.punch_in && attendance?.punch_out);

  const buttonLabel = doneForToday ? "Done today" : punchedInOnly ? "Punch Out" : "Punch In";
  const busy = locating || submitting;

  const elapsed = useMemo(() => {
    if (!now || !punchedInOnly || !attendance?.punch_in) return null;
    const ms = now.getTime() - new Date(attendance.punch_in).getTime();
    if (ms <= 0) return "0h 00m 00s";
    const totalSeconds = Math.floor(ms / 1000);
    const h = Math.floor(totalSeconds / 3600);
    const m = Math.floor((totalSeconds % 3600) / 60);
    const s = totalSeconds % 60;
    return `${h}h ${String(m).padStart(2, "0")}m ${String(s).padStart(2, "0")}s`;
  }, [now, punchedInOnly, attendance?.punch_in]);

  const startPunch = async () => {
    if (doneForToday || busy) return;
    setLocating(true);
    try {
      const coords = await getCurrentPosition();
      if (profile?.punch_type === "selfie") {
        setPendingCoords(coords);
        setCameraOpen(true);
      } else {
        await submitPunch(coords);
      }
    } catch (err) {
      show(err instanceof Error ? err.message : "Couldn't get your location.", "error");
    } finally {
      setLocating(false);
    }
  };

  const submitPunch = async (coords: Coords, photo?: File) => {
    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append("lat", String(coords.lat));
      formData.append("lng", String(coords.lng));
      if (photo) formData.append("photo", photo);

      const res = await fetch("/api/attendance/punch", { method: "POST", body: formData });
      const data = await res.json();

      if (!res.ok) {
        show(data.msg || "Something went wrong.", "error");
        // The screen may be out of date, for example if selfies were just switched on.
        fetchToday();
      } else {
        show(data.msg, "success");
        setAttendance(data.attendance);
      }
    } catch {
      show("Network error — please try again.", "error");
    } finally {
      setSubmitting(false);
      setCameraOpen(false);
      setPendingCoords(null);
    }
  };

  const firstName = profile?.full_name?.split(" ")[0] ?? "";
  const timeString = now
    ? now.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true })
    : "--:--";
  const [clockMain, clockPeriod] = timeString.split(" ");
  const dateLabel = now
    ? now.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "2-digit" }).toUpperCase()
    : "";

  const statusTag = doneForToday ? "COMPLETED" : punchedInOnly ? "ON SHIFT" : "NOT PUNCHED IN";

  return (
    <div className="flex flex-col gap-5">
      {/* Signature Split Dark Atmospheric Hero */}
      <section className="hero-surface rounded-b-[32px] px-5 pb-6 pt-[calc(var(--safe-top)+18px)] text-white shadow-elevated">
        {/* Top bar: translucent branch pill + circular glass icon buttons */}
        <div className="flex items-center justify-between gap-2">
          <div className="hero-glass-btn inline-flex min-w-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium">
            <MapPin className="size-3.5 shrink-0 text-[#9AA5B4]" strokeWidth={1.9} />
            <span className="truncate">{branch?.name ?? (loading ? "Loading…" : "No branch")}</span>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle variant="glass-icon" />
            <Link
              href="/help"
              aria-label="Help & Access"
              className="hero-glass-btn flex size-9 items-center justify-center rounded-full"
            >
              <HelpCircle className="size-4" strokeWidth={1.8} />
            </Link>
            <div data-tour="notification-bell">
              <NotificationBell variant="glass" />
            </div>
          </div>
        </div>

        {/* Editorial greeting + Oxanium geometric clock */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="mt-6 flex items-end justify-between gap-3"
        >
          <div className="min-w-0">
            <p className="text-xs text-[#B8B8B8]">Good to see you,</p>
            <h1 className="font-serif truncate text-[26px] font-bold leading-tight text-white">
              {loading ? "Welcome back" : firstName || "Team member"}
            </h1>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="font-display tabular-nums text-[38px] font-semibold leading-none tracking-tight text-white">
                {clockMain}
              </span>
              {clockPeriod && (
                <span className="font-display text-sm font-medium text-[#999898]">
                  {clockPeriod}
                </span>
              )}
            </div>
            <p className="mt-1 text-[10px] font-medium uppercase tracking-[0.14em] text-[#999898]">
              {dateLabel || "TODAY"} · {statusTag}
            </p>
          </div>

          {elapsed && (
            <span className="font-display tabular-nums shrink-0 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-md">
              {elapsed}
            </span>
          )}
        </motion.div>

        {/* Compact 3-column dark tonal attribute strip (Travel shot pattern) */}
        <div className="mt-5 grid grid-cols-3 gap-2">
          <div className="hero-tile rounded-[14px] px-2.5 py-2">
            <p className="text-[10px] text-[#999898]">Punch Mode</p>
            <p className="mt-0.5 truncate text-xs font-semibold text-white">
              {profile?.punch_type === "selfie" ? "Selfie" : "One-tap"}
            </p>
          </div>
          <div className="hero-tile rounded-[14px] px-2.5 py-2">
            <p className="text-[10px] text-[#999898]">Geofence</p>
            <p className="mt-0.5 truncate text-xs font-semibold text-white">
              {profile?.location_required ? `${branch?.radius_meters ?? 0}m` : "Flexible"}
            </p>
          </div>
          <div className="hero-tile rounded-[14px] px-2.5 py-2">
            <p className="text-[10px] text-[#999898]">Shift</p>
            <p className="font-display tabular-nums mt-0.5 truncate text-xs font-semibold text-white">
              {shift?.hours ? (shift.working ? shift.hours.start.slice(0, 5) : "Off") : "—"}
            </p>
          </div>
        </div>

        {/* High-contrast full-pill primary CTA + circular glass quick actions */}
        <div className="mt-5 flex items-center gap-2.5">
          <motion.button
            data-tour="punch-button"
            whileTap={{ scale: doneForToday || busy ? 1 : 0.96 }}
            onClick={startPunch}
            disabled={doneForToday || busy || loading}
            className={`relative flex h-[52px] flex-1 items-center justify-center gap-2.5 rounded-full px-5 text-sm font-semibold tracking-tight transition-all disabled:cursor-not-allowed ${
              doneForToday
                ? "bg-[#4F7286] text-white shadow-glow-success"
                : punchedInOnly
                  ? "bg-[#8C3B46] text-white shadow-glow-danger hover:bg-[#9c4450]"
                  : "bg-white text-[#1D1C1C] shadow-glow hover:bg-[#E2E6E7]"
            }`}
          >
            {busy ? (
              <Loader2 className="size-4 animate-spin" />
            ) : doneForToday ? (
              <CheckCircle2 className="size-[18px]" strokeWidth={2} />
            ) : punchedInOnly ? (
              <LogOut className="size-[18px]" strokeWidth={2} />
            ) : (
              <LogIn className="size-[18px]" strokeWidth={2} />
            )}
            <span>{busy ? "Please wait…" : buttonLabel}</span>
          </motion.button>

          <Link
            href="/history"
            aria-label="History"
            className="hero-glass-btn flex size-[52px] shrink-0 items-center justify-center rounded-full"
          >
            <History className="size-[19px]" strokeWidth={1.75} />
          </Link>
          <Link
            href="/leave"
            aria-label="Leave"
            className="hero-glass-btn flex size-[52px] shrink-0 items-center justify-center rounded-full"
          >
            <CalendarOff className="size-[19px]" strokeWidth={1.75} />
          </Link>
        </div>
      </section>

      {/* Crisp Light Alabaster Body */}
      <div className="flex flex-col gap-5 px-4">
        {(holidayToday || leaveToday) && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-center gap-3 rounded-2xl bg-[var(--bg-elevated)] p-3.5 shadow-soft"
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#8A7996] text-white">
              {holidayToday ? <PartyPopper className="size-4" /> : <CalendarOff className="size-4" />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-[var(--text)]">
                {holidayToday ? holidayToday : leaveToday?.leaveTypeName}
              </p>
              <p className="text-[11px] text-[var(--text-muted)]">
                {holidayToday
                  ? "Company holiday today"
                  : `Approved leave${leaveToday?.isHalfDay ? " (half day)" : ""}`}
              </p>
            </div>
            <Badge tone={holidayToday ? "violet" : "info"}>
              {holidayToday ? "Holiday" : "Leave"}
            </Badge>
          </motion.div>
        )}

        {/* Today's Activity (flat white row cards) */}
        <section className="flex flex-col gap-2.5" data-tour="punch-summary">
          <div className="flex items-center justify-between px-1">
            <h2 className="font-serif text-base font-bold text-[var(--text)]">
              Today&apos;s Activity
            </h2>
            <Link
              href="/history"
              className="inline-flex items-center gap-0.5 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)]"
            >
              See all <ChevronRight className="size-3.5" />
            </Link>
          </div>

          <Card className="flex items-center gap-3 p-3.5">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#101010] text-white dark:bg-white dark:text-[#101010]">
              <LogIn className="size-4" strokeWidth={1.9} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-[var(--text)]">Punch In</p>
              <p className="text-[11px] text-[var(--text-muted)]">
                {profile?.punch_type === "selfie" ? "Selfie verification" : "One-tap GPS"}
              </p>
            </div>
            <div className="text-right">
              <div className="font-display tabular-nums text-sm font-semibold text-[var(--text)]">
                {loading ? <Skeleton className="h-4 w-16" /> : formatTime(attendance?.punch_in ?? null)}
              </div>
              <p className="text-[11px] text-[var(--text-muted)]">
                {attendance?.punch_in ? "Recorded" : "Pending"}
              </p>
            </div>
          </Card>

          <Card className="flex items-center gap-3 p-3.5">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#6B5A56] text-white">
              <LogOut className="size-4" strokeWidth={1.9} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-[var(--text)]">Punch Out</p>
              <p className="text-[11px] text-[var(--text-muted)]">
                {profile?.location_required ? "Geofence enforced" : "Flexible location"}
              </p>
            </div>
            <div className="text-right">
              <div className="font-display tabular-nums text-sm font-semibold text-[var(--text)]">
                {loading ? <Skeleton className="h-4 w-16" /> : formatTime(attendance?.punch_out ?? null)}
              </div>
              <p className="text-[11px] text-[var(--text-muted)]">
                {attendance?.punch_out ? "Recorded" : "Pending"}
              </p>
            </div>
          </Card>

          {shift && (shift.hours || shift.holidayName) && <ShiftCard shift={shift} upcoming={upcoming} />}
        </section>

        {profile?.field_visits_enabled && (
          <Link href="/visits" className="block" data-tour="home-visits">
            <Card variant="interactive" className="flex items-center gap-3 p-3.5">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#4F7286] text-white">
                <MapPinned className="size-4" strokeWidth={1.9} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-[var(--text)]">Field visits</p>
                <p className="text-[11px] text-[var(--text-muted)]">Check in and out at a client</p>
              </div>
              <ChevronRight className="size-4 shrink-0 text-[var(--text-subtle)]" />
            </Card>
          </Link>
        )}

        {/* Quick access strip */}
        <div className="grid grid-cols-2 gap-2.5">
          <Link href="/profile" className="block">
            <Card variant="interactive" className="flex items-center gap-2.5 p-3">
              <span className="flex size-8 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--text)]">
                <User className="size-3.5" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-[var(--text)]">My Profile</p>
                <p className="truncate text-[10px] text-[var(--text-muted)]">
                  {profile?.employee_code ?? "Account"}
                </p>
              </div>
            </Card>
          </Link>
          <Link href="/help" className="block">
            <Card variant="interactive" className="flex items-center gap-2.5 p-3">
              <span className="flex size-8 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--text)]">
                {profile?.punch_type === "selfie" ? (
                  <Camera className="size-3.5" />
                ) : (
                  <HelpCircle className="size-3.5" />
                )}
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-[var(--text)]">Help & Access</p>
                <p className="truncate text-[10px] text-[var(--text-muted)] capitalize">
                  {profile?.role ?? "Guide"}
                </p>
              </div>
            </Card>
          </Link>
        </div>
      </div>

      <CameraCapture
        open={cameraOpen}
        title={punchedInOnly ? "Punch out selfie" : "Punch in selfie"}
        onCapture={(file) => pendingCoords && submitPunch(pendingCoords, file)}
        submitting={submitting}
        onClose={() => {
          setCameraOpen(false);
          setPendingCoords(null);
        }}
      />
    </div>
  );
}
