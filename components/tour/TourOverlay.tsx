"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import type { TourStep } from "@/lib/tour-steps";

interface TourOverlayProps {
  steps: TourStep[];
  activeIndex: number;
  onIndexChange: (index: number) => void;
  onFinish: () => void;
}

export function TourOverlay({ steps, activeIndex, onIndexChange, onFinish }: TourOverlayProps) {
  const router = useRouter();
  const pathname = usePathname();
  const step = steps[activeIndex];
  const [rect, setRect] = useState<DOMRect | null>(null);

  useEffect(() => {
    if (pathname !== step.path) {
      router.push(step.path);
      setRect(null);
      return;
    }
    if (!step.target) {
      setRect(null);
      return;
    }

    let raf = 0;
    let cancelled = false;
    const measure = () => {
      if (cancelled) return;
      const el = document.querySelector(`[data-tour="${step.target}"]`);
      if (el) {
        setRect(el.getBoundingClientRect());
      } else {
        raf = requestAnimationFrame(measure);
      }
    };
    measure();

    const onViewportChange = () => {
      const el = document.querySelector(`[data-tour="${step.target}"]`);
      if (el) setRect(el.getBoundingClientRect());
    };
    window.addEventListener("resize", onViewportChange);
    window.addEventListener("scroll", onViewportChange, true);

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onViewportChange);
      window.removeEventListener("scroll", onViewportChange, true);
    };
  }, [step, pathname, router]);

  const goNext = () => {
    if (activeIndex >= steps.length - 1) {
      onFinish();
    } else {
      onIndexChange(activeIndex + 1);
    }
  };

  const goBack = () => {
    if (activeIndex > 0) onIndexChange(activeIndex - 1);
  };

  const choose = (skipToId?: string) => {
    if (!skipToId) {
      goNext();
      return;
    }
    const targetIndex = steps.findIndex((s) => s.id === skipToId);
    onIndexChange(targetIndex >= 0 ? targetIndex : steps.length - 1);
  };

  const showingTarget = Boolean(step.target) && pathname === step.path;
  const ready = pathname === step.path && (!step.target || rect !== null);

  return (
    <div className="fixed inset-0 z-[70]">
      {/* Blocks interaction with the real page underneath for the whole
          duration of the tour — the spotlight below is purely visual
          (box-shadow doesn't intercept clicks), so this catcher is what
          actually stops an accidental tap on, say, the real punch button. */}
      <div className="fixed inset-0" />

      {showingTarget && rect ? (
        <div
          className="pointer-events-none fixed rounded-2xl transition-all duration-200"
          style={{
            top: rect.top - 6,
            left: rect.left - 6,
            width: rect.width + 12,
            height: rect.height + 12,
            boxShadow: "0 0 0 9999px rgba(0,0,0,0.65)",
          }}
        />
      ) : (
        <div className="pointer-events-none fixed inset-0 bg-black/65" />
      )}

      <AnimatePresence mode="wait">
        {ready && (
          <motion.div
            key={step.id}
            initial={{ y: 24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 12, opacity: 0 }}
            transition={{ type: "spring", stiffness: 380, damping: 32 }}
            className="safe-bottom fixed inset-x-0 bottom-0 z-[71] mx-auto max-w-md rounded-t-3xl bg-[var(--bg-elevated)] p-5 shadow-card"
          >
            <div className="mb-1 flex items-start justify-between gap-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-brand-600 dark:text-brand-300">
                Step {activeIndex + 1} of {steps.length}
              </p>
              <button
                onClick={onFinish}
                className="rounded-full p-1 text-slate-400 hover:bg-black/5 hover:text-slate-600 dark:hover:bg-white/10"
                aria-label="Skip tour"
              >
                <X className="size-4" />
              </button>
            </div>

            <h2 className="text-base font-semibold text-[var(--text)]">{step.title}</h2>
            <p className="mt-1.5 text-sm text-[var(--text-muted)]">{step.body}</p>

            <div className="mt-4 flex items-center justify-between gap-3">
              {step.type === "choice" ? (
                <div className="flex w-full gap-2.5">
                  <button
                    onClick={() => choose(step.skipToId)}
                    className="flex-1 rounded-2xl border border-black/10 px-4 py-2.5 text-sm font-semibold text-[var(--text)] hover:bg-black/5 dark:border-white/10 dark:hover:bg-white/10"
                  >
                    {step.noLabel}
                  </button>
                  <button
                    onClick={goNext}
                    className="flex-1 rounded-2xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
                  >
                    {step.yesLabel}
                  </button>
                </div>
              ) : (
                <>
                  <button
                    onClick={goBack}
                    disabled={activeIndex === 0}
                    className="text-sm font-medium text-[var(--text-muted)] disabled:opacity-0"
                  >
                    Back
                  </button>
                  <button
                    onClick={onFinish}
                    className="text-sm font-medium text-[var(--text-muted)]"
                  >
                    Skip tour
                  </button>
                  <button
                    onClick={goNext}
                    className="rounded-2xl bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
                  >
                    {activeIndex === steps.length - 1 ? "Finish" : "Next"}
                  </button>
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
