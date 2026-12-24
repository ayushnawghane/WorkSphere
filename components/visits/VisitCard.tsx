import type { ReactNode } from "react";
import { MapPin } from "lucide-react";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { formatDate } from "@/lib/utils";
import { describeVisitTime, mapLink, type VisitView } from "@/lib/visits";

const STATUS: Record<VisitView["status"], { label: string; tone: BadgeTone }> = {
  open: { label: "There now", tone: "success" },
  done: { label: "Done", tone: "neutral" },
  missed: { label: "Not checked out", tone: "danger" },
};

export function VisitCard({ visit, who, children }: { visit: VisitView; who?: string; children?: ReactNode }) {
  const { label, tone } = STATUS[visit.status];
  const places = [
    { label: "Check-in place", lat: visit.check_in_lat, lng: visit.check_in_lng },
    { label: "Check-out place", lat: visit.check_out_lat, lng: visit.check_out_lng },
  ];

  return (
    <Card className="flex flex-col gap-3 p-3.5">
      <div className="flex gap-3">
        {visit.photo_url && (
          <a
            href={visit.photo_url}
            target="_blank"
            rel="noreferrer"
            className="shrink-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed link, not worth optimizing */}
            <img
              src={visit.photo_url}
              alt={`Photo from ${visit.client_name}`}
              loading="lazy"
              className="size-16 rounded-xl bg-[var(--bg-subtle)] object-cover"
            />
          </a>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="min-w-0 break-words text-sm font-semibold text-[var(--text)]">{visit.client_name}</p>
            <Badge tone={tone} className="shrink-0">
              {label}
            </Badge>
          </div>
          {who && <p className="mt-0.5 text-xs text-[var(--text-muted)]">{who}</p>}
          <p className="tabular-nums mt-0.5 text-xs text-[var(--text-muted)]">
            {formatDate(visit.check_in_at)} · {describeVisitTime(visit)}
          </p>
        </div>
      </div>
      {visit.note && (
        <p className="whitespace-pre-line break-words text-xs leading-relaxed text-[var(--text)]">{visit.note}</p>
      )}
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        {places.map(
          (place) =>
            place.lat !== null &&
            place.lng !== null && (
              <a
                key={place.label}
                href={mapLink(place.lat, place.lng)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded text-xs font-medium text-[var(--text-muted)] underline-offset-2 hover:text-[var(--text)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
              >
                <MapPin className="size-3.5" /> {place.label}
              </a>
            )
        )}
      </div>
      {children}
    </Card>
  );
}
