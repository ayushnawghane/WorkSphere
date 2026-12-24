"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  ShieldCheck,
  CheckCircle2,
  Lock,
  PlayCircle,
  ExternalLink,
  ChevronDown,
  Search,
  MapPin,
  MapPinned,
  Wallet,
  Camera,
  Smartphone,
  BadgeCheck,
  Building2,
  Ban,
  Home,
  History,
  CalendarOff,
  Bell,
  User,
  Users,
  AlarmClock,
  CalendarDays,
  CalendarRange,
  Radio,
  Tags,
  CalendarCheck2,
  Clock,
  ClipboardList,
  Layers,
  LayoutDashboard,
} from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { Badge } from "@/components/ui/Badge";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { useTour } from "@/components/tour/TourProvider";
import {
  RBAC_FEATURES,
  getGlobalRestrictions,
  getRoleSummaryLines,
  hasFeatureAccess,
  type GuideCategory,
  type RbacFeatureItem,
} from "@/lib/rbac-guide";
import { cn } from "@/lib/utils";

type FilterMode = "all" | "allowed" | "restricted";

const FEATURE_ICONS: Record<string, typeof Home> = {
  home: Home,
  history: History,
  leave: CalendarOff,
  notifications: Bell,
  profile: User,
  visits: MapPinned,
  team: Users,
  "admin-dashboard": LayoutDashboard,
  "admin-live": Radio,
  "admin-shifts": AlarmClock,
  "admin-roster": CalendarRange,
  "admin-branches": Building2,
  "admin-employees": Users,
  "admin-holidays": CalendarDays,
  "admin-leave-types": Tags,
  "admin-leave-requests": CalendarCheck2,
  "admin-corrections": Clock,
  "admin-reports": ClipboardList,
  "admin-payroll": Wallet,
  "admin-visits": MapPinned,
  "platform-orgs": Layers,
};

const BADGE_TONE = {
  brand: "brand",
  emerald: "success",
  violet: "violet",
} as const;

const CATEGORY_ORDER: GuideCategory[] = ["Personal", "Team", "Administration", "Platform"];

export function HelpScreen() {
  const { startTour, access, accessLoading } = useTour();
  const [filter, setFilter] = useState<FilterMode>("all");
  const [query, setQuery] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>("home");

  const summary = useMemo(() => (access ? getRoleSummaryLines(access) : null), [access]);
  const restrictions = useMemo(() => (access ? getGlobalRestrictions(access) : []), [access]);

  const counts = useMemo(() => {
    if (!access) return { all: 0, allowed: 0, restricted: 0 };
    const allowed = RBAC_FEATURES.filter((f) => hasFeatureAccess(f, access)).length;
    return { all: RBAC_FEATURES.length, allowed, restricted: RBAC_FEATURES.length - allowed };
  }, [access]);

  const filteredByCategory = useMemo(() => {
    if (!access) return [];
    const q = query.trim().toLowerCase();

    return CATEGORY_ORDER.map((category) => {
      const items = RBAC_FEATURES.filter((item) => {
        if (item.category !== category) return false;
        const allowed = hasFeatureAccess(item, access);
        if (filter === "allowed" && !allowed) return false;
        if (filter === "restricted" && allowed) return false;
        if (!q) return true;
        return (
          item.title.toLowerCase().includes(q) ||
          item.path.toLowerCase().includes(q) ||
          item.summary.toLowerCase().includes(q) ||
          item.canDo.some((c) => c.toLowerCase().includes(q)) ||
          (item.cannotDo?.some((c) => c.toLowerCase().includes(q)) ?? false)
        );
      });
      return { category, items };
    }).filter((group) => group.items.length > 0);
  }, [access, filter, query]);

  if (accessLoading || !access || !summary) {
    return (
      <div className="flex flex-col gap-5 px-5 pt-6">
        <Skeleton className="h-8 w-44" />
        <Skeleton className="h-32 w-full rounded-2xl" />
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-20 w-full rounded-2xl" />
        <Skeleton className="h-20 w-full rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5 px-5 pt-6">
      <PageHeader
        title="Help & Access"
        subtitle="See what your role can do, what is restricted, and launch guided tours"
      />

      {/* Role summary + Full tour CTA */}
      <Card className="flex flex-col gap-3.5 p-4">
        <div className="flex items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300">
            <ShieldCheck className="size-5" />
          </div>
          <div className="flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              {summary.badges.map((b) => (
                <Badge key={b.label} tone={BADGE_TONE[b.tone]} dot>
                  {b.label}
                </Badge>
              ))}
            </div>
            <h2 className="mt-1.5 text-sm font-semibold text-[var(--text)]">{summary.title}</h2>
            <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-muted)]">
              {summary.description}
            </p>
          </div>
        </div>

        <Button fullWidth onClick={() => startTour("full")}>
          <PlayCircle className="size-4" /> Start full app tour
        </Button>
      </Card>

      {/* Account-level punch flags */}
      <div className="grid grid-cols-2 gap-2.5">
        <AccessPill
          icon={Building2}
          label="Branch"
          value={access.branchName ?? "Unassigned"}
        />
        <AccessPill
          icon={MapPin}
          label="Location check"
          value={access.locationRequired ? "Required" : "Not required"}
        />
        <AccessPill
          icon={access.punchType === "selfie" ? Camera : Smartphone}
          label="Punch mode"
          value={access.punchType === "selfie" ? "Selfie required" : "One-tap app"}
        />
        <AccessPill
          icon={BadgeCheck}
          label="Account status"
          value={access.isActive ? "Active" : "Inactive"}
        />
      </div>

      {/* Filter & Search */}
      <div className="flex flex-col gap-2.5">
        <div className="no-scrollbar flex gap-2 overflow-x-auto pb-0.5">
          {(
            [
              { id: "all", label: `All (${counts.all})` },
              { id: "allowed", label: `Can do (${counts.allowed})` },
              { id: "restricted", label: `Restricted (${counts.restricted})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={cn(
                "shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors",
                filter === tab.id
                  ? "bg-[#1D1C1C] text-white dark:bg-white dark:text-[#1D1C1C]"
                  : "bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:opacity-85"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative flex items-center rounded-xl border border-black/10 bg-[var(--bg-elevated)] px-3 focus-within:border-brand-500 dark:border-white/10">
          <Search className="size-4 text-slate-400" />
          <input
            type="search"
            placeholder="Search pages or actions…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full bg-transparent px-2.5 py-2 text-sm text-[var(--text)] outline-none placeholder:text-slate-400"
          />
        </div>
      </div>

      {/* Grouped Feature Cards */}
      {filteredByCategory.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No matching features"
          description="Try clearing your search or switching the filter tab."
        />
      ) : (
        <div className="flex flex-col gap-5">
          {filteredByCategory.map(({ category, items }) => (
            <section key={category} className="flex flex-col gap-2.5">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                {category}
              </h2>
              {items.map((item) => (
                <FeatureCard
                  key={item.id}
                  item={item}
                  allowed={hasFeatureAccess(item, access)}
                  expanded={expandedId === item.id}
                  onToggle={() => setExpandedId((prev) => (prev === item.id ? null : item.id))}
                  onStartTour={() => item.tourId && startTour(item.tourId)}
                />
              ))}
            </section>
          ))}
        </div>
      )}

      {/* Global Restrictions Summary */}
      <Card className="flex flex-col gap-2.5 p-4">
        <div className="flex items-center gap-2">
          <Ban className="size-4 text-rose-500" />
          <h2 className="text-sm font-semibold text-[var(--text)]">What you cannot do</h2>
        </div>
        <ul className="flex flex-col gap-2">
          {restrictions.map((line) => (
            <li key={line} className="flex items-start gap-2 text-xs leading-relaxed text-[var(--text-muted)]">
              <Lock className="mt-0.5 size-3.5 shrink-0 text-slate-400" />
              <span>{line}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

function AccessPill({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof MapPin;
  label: string;
  value: string;
}) {
  return (
    <Card className="flex items-center gap-2.5 p-3">
      <Icon className="size-4 shrink-0 text-brand-600 dark:text-brand-300" />
      <div className="min-w-0">
        <p className="text-[10px] uppercase tracking-wide text-[var(--text-muted)]">{label}</p>
        <p className="truncate text-xs font-semibold text-[var(--text)]">{value}</p>
      </div>
    </Card>
  );
}

function FeatureCard({
  item,
  allowed,
  expanded,
  onToggle,
  onStartTour,
}: {
  item: RbacFeatureItem;
  allowed: boolean;
  expanded: boolean;
  onToggle: () => void;
  onStartTour: () => void;
}) {
  const Icon = FEATURE_ICONS[item.id] ?? ShieldCheck;
  const requiredRoleLabel = {
    platform_admin: "Platform Admin",
    admin: "Org Admin",
    manager: "Manager",
    visitor: "Field staff",
    employee: "Employee",
  }[item.minAccess];

  return (
    <Card
      className={cn(
        "overflow-hidden transition-colors",
        !allowed && "opacity-80"
      )}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        className="flex w-full items-start gap-3 p-3.5 text-left"
      >
        <div
          className={cn(
            "flex size-9 shrink-0 items-center justify-center rounded-xl",
            allowed
              ? "bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300"
              : "bg-slate-100 text-slate-400 dark:bg-white/10 dark:text-slate-500"
          )}
        >
          {allowed ? <Icon className="size-4" /> : <Lock className="size-4" />}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <p className="text-sm font-semibold text-[var(--text)]">{item.title}</p>
            <Badge tone={allowed ? "success" : "neutral"}>
              {allowed ? "Allowed" : `${requiredRoleLabel} only`}
            </Badge>
          </div>
          <p className="mt-0.5 font-mono text-[11px] text-[var(--text-muted)]">{item.path}</p>
          <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">{item.summary}</p>
        </div>

        <ChevronDown
          className={cn(
            "mt-1 size-4 shrink-0 text-slate-400 transition-transform",
            expanded && "rotate-180"
          )}
        />
      </button>

      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden border-t border-black/[0.06] dark:border-white/[0.06]"
          >
            <div className="flex flex-col gap-3 p-3.5">
              <div>
                <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
                  {allowed ? "What you can do" : `Requires ${requiredRoleLabel} access`}
                </p>
                <ul className="flex flex-col gap-1.5">
                  {item.canDo.map((line) => (
                    <li key={line} className="flex items-start gap-2 text-xs text-[var(--text)]">
                      {allowed ? (
                        <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-500" />
                      ) : (
                        <Lock className="mt-0.5 size-3.5 shrink-0 text-slate-400" />
                      )}
                      <span className={cn(!allowed && "text-[var(--text-muted)]")}>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {allowed && item.cannotDo && item.cannotDo.length > 0 && (
                <div>
                  <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    Limits & restrictions
                  </p>
                  <ul className="flex flex-col gap-1.5">
                    {item.cannotDo.map((line) => (
                      <li key={line} className="flex items-start gap-2 text-xs text-[var(--text-muted)]">
                        <Ban className="mt-0.5 size-3.5 shrink-0 text-slate-400" />
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {allowed && (
                <div className="flex gap-2 pt-1">
                  {item.tourId && (
                    <button
                      type="button"
                      onClick={onStartTour}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-3 py-2 text-xs font-semibold text-white hover:bg-brand-700"
                    >
                      <PlayCircle className="size-3.5" /> Take tour
                    </button>
                  )}
                  <Link
                    href={item.path}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-black/10 px-3 py-2 text-xs font-semibold text-[var(--text)] hover:bg-black/5 dark:border-white/10 dark:hover:bg-white/10"
                  >
                    <ExternalLink className="size-3.5" /> Open page
                  </Link>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </Card>
  );
}
