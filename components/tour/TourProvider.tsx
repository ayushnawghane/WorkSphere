"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { TOUR_STEPS, type TourStep } from "@/lib/tour-steps";
import { TourOverlay } from "@/components/tour/TourOverlay";

interface TourContextValue {
  startTour: () => void;
}

const TourContext = createContext<TourContextValue | null>(null);

export function useTour() {
  const ctx = useContext(TourContext);
  if (!ctx) throw new Error("useTour must be used within a TourProvider");
  return ctx;
}

export function TourProvider({ children }: { children: React.ReactNode }) {
  const [role, setRole] = useState<"employee" | "admin" | null>(null);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  useEffect(() => {
    fetch("/api/attendance/today")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const profile = data?.profile;
        if (!profile) return;
        setRole(profile.role);
        if (!profile.tour_completed_at) setActiveIndex(0);
      })
      .catch(() => {});
  }, []);

  const steps = useMemo<TourStep[]>(
    () => TOUR_STEPS.filter((step) => !step.roles || (role && step.roles.includes(role))),
    [role]
  );

  const startTour = useCallback(() => setActiveIndex(0), []);

  const finish = useCallback(() => {
    setActiveIndex(null);
    fetch("/api/profile/tour-complete", { method: "POST" }).catch(() => {});
  }, []);

  return (
    <TourContext.Provider value={{ startTour }}>
      {children}
      {activeIndex !== null && steps.length > 0 && (
        <TourOverlay steps={steps} activeIndex={activeIndex} onIndexChange={setActiveIndex} onFinish={finish} />
      )}
    </TourContext.Provider>
  );
}
