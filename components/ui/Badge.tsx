import { cn } from "@/lib/utils";
import type { HTMLAttributes } from "react";

export type BadgeTone =
  | "brand"
  | "success"
  | "warning"
  | "danger"
  | "info"
  | "violet"
  | "neutral";

// Desaturated, restrained neo-fintech category palette
const TONE_CLASSES: Record<BadgeTone, string> = {
  brand: "bg-[#2F3E6E]/10 text-[#2F3E6E] dark:bg-[#2F3E6E]/35 dark:text-[#C5D0EA]",
  success: "bg-[#4F7286]/12 text-[#365466] dark:bg-[#4F7286]/30 dark:text-[#C8DDE8]",
  warning: "bg-[#6B5A56]/12 text-[#544541] dark:bg-[#6B5A56]/35 dark:text-[#E2D6D3]",
  danger: "bg-[#8C3B46]/12 text-[#782E38] dark:bg-[#8C3B46]/35 dark:text-[#F0C8CD]",
  info: "bg-[#4F7286]/12 text-[#365466] dark:bg-[#4F7286]/30 dark:text-[#C8DDE8]",
  violet: "bg-[#8A7996]/15 text-[#5D4E68] dark:bg-[#8A7996]/30 dark:text-[#E3DCE8]",
  neutral: "bg-[var(--bg-subtle)] text-[var(--text-muted)]",
};

const DOT_CLASSES: Record<BadgeTone, string> = {
  brand: "bg-[#2F3E6E] dark:bg-[#9AA5B4]",
  success: "bg-[#4F7286] dark:bg-[#8BB2C7]",
  warning: "bg-[#6B5A56] dark:bg-[#C0ABA6]",
  danger: "bg-[#8C3B46] dark:bg-[#D9828D]",
  info: "bg-[#4F7286] dark:bg-[#8BB2C7]",
  violet: "bg-[#8A7996] dark:bg-[#C1B3CB]",
  neutral: "bg-[#818283]",
};

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
  dot?: boolean;
}

export function Badge({
  tone = "neutral",
  dot = false,
  className,
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-semibold tracking-[0.02em]",
        TONE_CLASSES[tone],
        className
      )}
      {...props}
    >
      {dot && <span className={cn("size-1.5 rounded-full", DOT_CLASSES[tone])} />}
      {children}
    </span>
  );
}
