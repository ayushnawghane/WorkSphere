"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { User, Building2, MapPinned, BadgeCheck, KeyRound, Bell, BellOff, HelpCircle, ShieldCheck } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { Sheet } from "@/components/ui/Sheet";
import { Field, inputClass } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { SignOutButton } from "@/components/SignOutButton";
import { ThemeToggle } from "@/components/ThemeToggle";
import { createClient } from "@/lib/supabase/client";
import { getPushStatus, subscribeToPush, unsubscribeFromPush, type PushStatus } from "@/lib/push-client";
import { useTour } from "@/components/tour/TourProvider";
import type { Branch, Profile } from "@/lib/database.types";

export function ProfileScreen() {
  const router = useRouter();
  const { startTour } = useTour();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [branch, setBranch] = useState<Branch | null>(null);
  const [loading, setLoading] = useState(true);
  const [passwordSheetOpen, setPasswordSheetOpen] = useState(false);
  const [pushStatus, setPushStatus] = useState<PushStatus>("unsubscribed");
  const [pushBusy, setPushBusy] = useState(false);
  const { show } = useToast();

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/attendance/today");
        if (res.status === 401) {
          router.replace("/login");
          return;
        }
        const data = await res.json();
        if (!res.ok) {
          show(data.msg || "Could not load profile.", "error");
          return;
        }
        setProfile(data.profile ?? null);
        setBranch(data.branch ?? null);
      } catch {
        show("Network error — couldn't load profile.", "error");
      } finally {
        setLoading(false);
      }
    })();
    getPushStatus().then(setPushStatus).catch(() => setPushStatus("unsupported"));
  }, [router, show]);

  const togglePush = async () => {
    setPushBusy(true);
    try {
      if (pushStatus === "subscribed") {
        await unsubscribeFromPush();
        setPushStatus("unsubscribed");
        show("Push notifications turned off", "success");
      } else {
        const granted = await subscribeToPush();
        if (!granted) {
          show("Enable notifications in your browser/device settings to turn this on.", "error");
        } else {
          setPushStatus("subscribed");
          show("Push notifications turned on", "success");
        }
      }
    } finally {
      setPushBusy(false);
    }
  };

  const initials = profile?.full_name
    ?.split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="flex flex-col gap-5 px-5 pt-6">
      <h1 className="font-serif pt-[var(--safe-top)] text-[26px] font-bold tracking-tight text-[var(--text)]">
        Profile
      </h1>

      <Card className="flex flex-col items-center gap-3 p-6">
        <div className="font-display flex size-16 items-center justify-center rounded-full bg-[#1D1C1C] text-lg font-semibold text-white dark:bg-white dark:text-[#1D1C1C]">
          {loading ? <Skeleton className="size-16 rounded-full" /> : initials || <User className="size-7" />}
        </div>
        {loading ? (
          <Skeleton className="h-5 w-32" />
        ) : (
          <div className="text-center">
            <p className="font-semibold text-[var(--text)]">{profile?.full_name}</p>
            <p className="text-xs text-[var(--text-muted)]">{profile?.employee_code}</p>
          </div>
        )}
      </Card>

      <Card data-tour="profile-card" className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
        <InfoRow icon={Building2} label="Branch" value={loading ? undefined : branch?.name ?? "Not assigned"} />
        <InfoRow
          icon={MapPinned}
          label="Location check"
          value={loading ? undefined : profile?.location_required ? "Required" : "Not required"}
        />
        <InfoRow
          icon={BadgeCheck}
          label="Status"
          value={loading ? undefined : profile?.is_active ? "Active" : "Inactive"}
        />
      </Card>

      <Card className="flex flex-col gap-2.5 p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
          Appearance
        </p>
        <ThemeToggle variant="segmented" />
      </Card>

      {pushStatus !== "unsupported" && (
        <div data-tour="profile-push">
          <Button variant="secondary" fullWidth loading={pushBusy} onClick={togglePush}>
            {pushStatus === "subscribed" ? (
              <>
                <BellOff className="size-4" /> Turn off push notifications
              </>
            ) : (
              <>
                <Bell className="size-4" /> Turn on push notifications
              </>
            )}
          </Button>
        </div>
      )}

      <div data-tour="profile-security" className="flex flex-col gap-3">
        <Button variant="secondary" fullWidth onClick={() => setPasswordSheetOpen(true)}>
          <KeyRound className="size-4" /> Change password
        </Button>

        <Link
          href="/help"
          className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-black/10 bg-[var(--bg-elevated)] px-5 py-3 text-sm font-semibold text-[var(--text)] transition-colors hover:bg-black/5 dark:border-white/10 dark:hover:bg-white/10"
        >
          <ShieldCheck className="size-4" /> Help & access guide
        </Link>

        <Button variant="secondary" fullWidth onClick={() => startTour("full")}>
          <HelpCircle className="size-4" /> Replay full tour
        </Button>
      </div>

      <SignOutButton fullWidth />

      <ChangePasswordSheet open={passwordSheetOpen} onClose={() => setPasswordSheetOpen(false)} />
    </div>
  );
}

function ChangePasswordSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { show } = useToast();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirmPassword) {
      show("Passwords do not match.", "error");
      return;
    }
    setSubmitting(true);
    const supabase = createClient();
    const { error } = await supabase.auth.updateUser({ password });
    setSubmitting(false);
    if (error) {
      show(error.message, "error");
      return;
    }
    show("Password updated", "success");
    setPassword("");
    setConfirmPassword("");
    onClose();
  };

  return (
    <Sheet open={open} title="Change password" onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <Field label="New password">
          <input
            className={inputClass}
            type="password"
            minLength={6}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </Field>
        <Field label="Confirm new password">
          <input
            className={inputClass}
            type="password"
            minLength={6}
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
          />
        </Field>
        <Button type="submit" fullWidth loading={submitting}>
          Update password
        </Button>
      </form>
    </Sheet>
  );
}

function InfoRow({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Building2;
  label: string;
  value?: string;
}) {
  return (
    <div className="flex items-center justify-between px-4 py-3">
      <div className="flex items-center gap-2 text-sm text-[var(--text-muted)]">
        <Icon className="size-4" />
        {label}
      </div>
      {value === undefined ? (
        <Skeleton className="h-4 w-20" />
      ) : (
        <span className="text-sm font-medium text-[var(--text)]">{value}</span>
      )}
    </div>
  );
}
