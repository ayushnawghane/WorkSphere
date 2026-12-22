"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { getTourStepsForId, type FeatureTourId, type TourStep } from "@/lib/tour-steps";
import type { UserAccessContext } from "@/lib/rbac-guide";
import { TourOverlay } from "@/components/tour/TourOverlay";

interface TourContextValue {
  startTour: (tourId?: FeatureTourId) => void;
  access: UserAccessContext | null;
  accessLoading: boolean;
}

const TourContext = createContext<TourContextValue | null>(null);

export function useTour() {
  const ctx = useContext(TourContext);
  if (!ctx) throw new Error("useTour must be used within a TourProvider");
  return ctx;
}

export function TourProvider({ children }: { children: React.ReactNode }) {
  const [access, setAccess] = useState<UserAccessContext | null>(null);
  const [accessLoading, setAccessLoading] = useState(true);
  const [activeTourId, setActiveTourId] = useState<FeatureTourId | null>(null);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/attendance/today")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        const profile = data?.profile;
        if (!profile) return;
        setAccess({
          role: profile.role,
          isPlatformAdmin: Boolean(data?.isPlatformAdmin),
          locationRequired: Boolean(profile.location_required),
          punchType: profile.punch_type === "selfie" ? "selfie" : "app",
          isActive: Boolean(profile.is_active),
          branchName: data?.branch?.name ?? null,
        });
        if (!profile.tour_completed_at) {
          setActiveTourId("full");
          setActiveIndex(0);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setAccessLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const activeTour = useMemo<{ label: string; steps: TourStep[]; isFull: boolean } | null>(() => {
    if (!activeTourId) return null;
    return getTourStepsForId(activeTourId, access?.role ?? null);
  }, [activeTourId, access?.role]);

  const startTour = useCallback(
    (tourId: FeatureTourId = "full") => {
      const resolved = getTourStepsForId(tourId, access?.role ?? null);
      if (resolved.steps.length === 0) return;
      setActiveTourId(tourId);
      setActiveIndex(0);
    },
    [access?.role]
  );

  const finish = useCallback(() => {
    const wasFull = activeTourId === "full";
    setActiveIndex(null);
    setActiveTourId(null);
    if (wasFull) {
      fetch("/api/profile/tour-complete", { method: "POST" }).catch(() => {});
    }
  }, [activeTourId]);

  return (
    <TourContext.Provider value={{ startTour, access, accessLoading }}>
      {children}
      {activeIndex !== null && activeTour && activeTour.steps.length > 0 && (
        <TourOverlay
          steps={activeTour.steps}
          tourLabel={activeTour.isFull ? undefined : activeTour.label}
          activeIndex={activeIndex}
          onIndexChange={setActiveIndex}
          onFinish={finish}
        />
      )}
    </TourContext.Provider>
  );
}
