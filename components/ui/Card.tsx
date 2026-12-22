import { cn } from "@/lib/utils";
import type { HTMLAttributes } from "react";

type CardVariant = "default" | "muted" | "interactive" | "glass";

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: CardVariant;
}

const variantClasses: Record<CardVariant, string> = {
  default:
    "bg-[var(--bg-elevated)] shadow-soft",
  muted:
    "bg-[var(--bg-subtle)]",
  interactive:
    "bg-[var(--bg-elevated)] shadow-soft transition-all duration-150 hover:bg-[#fafbfc] dark:hover:bg-[#19202d] active:scale-[0.99]",
  glass:
    "surface-glass border border-[var(--border)] shadow-nav",
};

export function Card({ className, variant = "default", ...props }: CardProps) {
  return (
    <div
      className={cn("rounded-2xl", variantClasses[variant], className)}
      {...props}
    />
  );
}
