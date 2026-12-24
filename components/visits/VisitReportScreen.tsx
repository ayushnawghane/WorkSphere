"use client";

import { useEffect, useState } from "react";
import { Download, MapPinned } from "lucide-react";
import { VisitCard } from "@/components/visits/VisitCard";
import { BranchSearch, matchesFilter } from "@/components/ui/BranchSearch";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field, inputClass } from "@/components/ui/Field";
import { PageHeader } from "@/components/ui/PageHeader";
import { Skeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/Toast";
import { addDays } from "@/lib/schedule";
import { downloadCsv, todayLocalDate } from "@/lib/utils";
import { MAX_VISIT_RANGE_DAYS, visitsCsv, type VisitReportEntry } from "@/lib/visits";

/** Visits by date and person: everyone's for admins, their own team's for managers. */
export function VisitReportScreen({ area }: { area: "admin" | "team" }) {
  const { show } = useToast();
  const [today] = useState(todayLocalDate);
  const [range, setRange] = useState({ from: today, to: today });
  const [visits, setVisits] = useState<VisitReportEntry[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState({ search: "", branchId: "" });

  useEffect(() => {
    let cancelled = false;
    setVisits(null);
    setFailed(false);
    fetch(`/api/${area}/visits?${new URLSearchParams(range)}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.msg);
        if (!cancelled) setVisits(data.visits);
      })
      .catch((err) => {
        if (cancelled) return;
        setFailed(true);
        show((err instanceof Error && err.message) || "Could not load visits.", "error");
      });
    return () => {
      cancelled = true;
    };
  }, [area, range, show]);

  // Moving one date carries the other along when they would end up too far apart.
  const setDate = (key: "from" | "to", date: string) => {
    if (!date) return;
    setRange((old) => {
      const next = { ...old, [key]: date };
      const furthest = MAX_VISIT_RANGE_DAYS - 1;
      if (key === "from") {
        if (next.to < date) next.to = date;
        else if (next.to > addDays(date, furthest)) next.to = addDays(date, furthest);
      } else if (next.from > date) next.from = date;
      else if (next.from < addDays(date, -furthest)) next.from = addDays(date, -furthest);
      return next;
    });
  };

  const shown = (visits ?? []).filter((v) => matchesFilter(v, filter));

  return (
    <div className="flex flex-col gap-4 px-5 pt-6">
      <PageHeader
        title="Field visits"
        subtitle={`Up to ${MAX_VISIT_RANGE_DAYS} days at a time.`}
        backHref={`/${area}`}
        tourTarget={`${area}-visits-header`}
        action={
          area === "admin" && (
            <Button
              size="sm"
              disabled={shown.length === 0}
              onClick={() => downloadCsv(`visits-${range.from}-to-${range.to}.csv`, visitsCsv(shown))}
            >
              <Download className="size-3.5" /> Export CSV
            </Button>
          )
        }
      />

      <div className="grid grid-cols-2 gap-2">
        {(["from", "to"] as const).map((key) => (
          <Field key={key} label={key === "from" ? "From" : "To"}>
            <input
              className={inputClass}
              type="date"
              max={today}
              value={range[key]}
              onChange={(e) => setDate(key, e.target.value)}
            />
          </Field>
        ))}
      </div>
      {visits && visits.length > 0 && <BranchSearch people={visits} value={filter} onChange={setFilter} />}

      {failed ? null : !visits ? (
        Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-28 w-full rounded-2xl" />)
      ) : shown.length === 0 ? (
        <EmptyState
          icon={MapPinned}
          title="No visits"
          description={
            visits.length > 0
              ? "Try another name or branch."
              : area === "admin"
                ? "People log visits once you switch on field visits for them in Employees."
                : "Nobody in your team logged a visit on these dates."
          }
        />
      ) : (
        <>
          <p className="px-1 text-xs text-[var(--text-muted)]">
            {shown.length} {shown.length === 1 ? "visit" : "visits"}
          </p>
          {shown.map((visit) => (
            <VisitCard key={visit.id} visit={visit} who={`${visit.employee_name} · ${visit.employee_code}`} />
          ))}
        </>
      )}
    </div>
  );
}
