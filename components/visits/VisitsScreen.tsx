"use client";

import { useEffect, useState } from "react";
import { Camera, LogOut, MapPinned } from "lucide-react";
import { CameraCapture } from "@/components/CameraCapture";
import { VisitCard } from "@/components/visits/VisitCard";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field, inputClass } from "@/components/ui/Field";
import { PageHeader } from "@/components/ui/PageHeader";
import { Skeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/Toast";
import { getCurrentPosition, type Coords } from "@/lib/geo";
import { cn } from "@/lib/utils";
import { MAX_CLIENT_NAME, MAX_VISIT_NOTE, type VisitView } from "@/lib/visits";

export function VisitsScreen() {
  const { show } = useToast();
  const [visits, setVisits] = useState<VisitView[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [client, setClient] = useState("");
  const [note, setNote] = useState("");
  const [coords, setCoords] = useState<Coords | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch("/api/visits")
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.msg);
        setVisits(data.visits);
      })
      .catch((err) => setError((err instanceof Error && err.message) || "Could not load your visits"));
  }, []);

  const locate = async (): Promise<Coords | null> => {
    try {
      return await getCurrentPosition();
    } catch (err) {
      show(err instanceof Error ? err.message : "Couldn't get your location.", "error");
      return null;
    }
  };

  /** Sends a request and puts the visit it returns at the top of the list. */
  const send = async (url: string, init: RequestInit, done: string): Promise<boolean> => {
    try {
      const res = await fetch(url, { method: "POST", ...init });
      const data = await res.json();
      if (!res.ok) {
        show(data.msg || "Something went wrong.", "error");
        return false;
      }
      const saved: VisitView = data.visit;
      setVisits((list) => [saved, ...(list ?? []).filter((v) => v.id !== saved.id)]);
      show(done, "success");
      return true;
    } catch {
      show("Network error, please try again.", "error");
      return false;
    }
  };

  const startCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setCoords(await locate());
    setBusy(false);
  };

  const checkIn = async (photo: File) => {
    if (!coords) return;
    setBusy(true);
    const body = new FormData();
    body.append("client_name", client);
    body.append("note", note);
    body.append("lat", String(coords.lat));
    body.append("lng", String(coords.lng));
    body.append("photo", photo);
    if (await send("/api/visits", { body }, "Checked in")) {
      setCoords(null);
      setClient("");
      setNote("");
    }
    setBusy(false);
  };

  const checkOut = async (visit: VisitView) => {
    setBusy(true);
    const at = await locate();
    if (at) {
      const headers = { "Content-Type": "application/json" };
      await send(`/api/visits/${visit.id}/check-out`, { headers, body: JSON.stringify(at) }, "Checked out");
    }
    setBusy(false);
  };

  const open = visits?.find((v) => v.status === "open");
  const past = visits?.filter((v) => v !== open) ?? [];

  return (
    <div className="flex flex-col gap-4 px-5 pt-6">
      <PageHeader
        title="Field visits"
        subtitle="Your location is recorded only when you check in and check out."
        backHref="/home"
        tourTarget="visits-header"
      />

      {error ? (
        <EmptyState icon={MapPinned} title={error} />
      ) : !visits ? (
        <>
          <Skeleton className="h-56 w-full rounded-2xl" />
          <Skeleton className="h-24 w-full rounded-2xl" />
        </>
      ) : (
        <>
          {open ? (
            <VisitCard visit={open}>
              <Button fullWidth onClick={() => checkOut(open)} loading={busy}>
                <LogOut className="size-4" /> Check out
              </Button>
            </VisitCard>
          ) : (
            <Card className="p-4">
              <form onSubmit={startCheckIn} className="flex flex-col gap-3">
                <Field label="Client">
                  <input
                    className={inputClass}
                    value={client}
                    maxLength={MAX_CLIENT_NAME}
                    onChange={(e) => setClient(e.target.value)}
                    placeholder="Who are you visiting?"
                    required
                  />
                </Field>
                <Field label="Note (optional)">
                  <textarea
                    className={cn(inputClass, "min-h-20 resize-y")}
                    value={note}
                    maxLength={MAX_VISIT_NOTE}
                    onChange={(e) => setNote(e.target.value)}
                  />
                </Field>
                <Button type="submit" fullWidth loading={busy} disabled={!client.trim()}>
                  <Camera className="size-4" /> Take a photo and check in
                </Button>
              </form>
            </Card>
          )}

          <h2 className="px-1 pt-2 font-serif text-base font-bold text-[var(--text)]">Recent visits</h2>
          {past.length === 0 ? (
            <p className="px-1 text-sm text-[var(--text-muted)]">Visits you finish show up here.</p>
          ) : (
            past.map((visit) => <VisitCard key={visit.id} visit={visit} />)
          )}
        </>
      )}

      <CameraCapture
        open={coords !== null}
        title="Photo of the site"
        facing="environment"
        submitting={busy}
        onCapture={checkIn}
        onClose={() => {
          if (!busy) setCoords(null);
        }}
      />
    </div>
  );
}
