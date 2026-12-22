"use client";

import { forwardRef } from "react";
import { motion, type HTMLMotionProps } from "framer-motion";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

type Variant = "primary" | "secondary" | "soft" | "ghost" | "danger" | "glass";
type Size = "sm" | "md" | "lg";

interface ButtonProps extends Omit<HTMLMotionProps<"button">, "ref" | "children"> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  fullWidth?: boolean;
  children?: React.ReactNode;
}

const variantClasses: Record<Variant, string> = {
  primary:
    "bg-[#1D1C1C] text-white hover:bg-[#2E2D2D] dark:bg-white dark:text-[#1D1C1C] dark:hover:bg-[#E2E6E7] disabled:opacity-45",
  secondary:
    "bg-[var(--bg-elevated)] text-[var(--text)] border border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] disabled:opacity-50",
  soft:
    "bg-[var(--bg-subtle)] text-[var(--text)] hover:opacity-85 disabled:opacity-50",
  ghost:
    "bg-transparent text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text)] disabled:opacity-45",
  danger:
    "bg-[#8C3B46] text-white hover:bg-[#732F38] disabled:opacity-45",
  glass:
    "hero-glass-btn disabled:opacity-45",
};

const sizeClasses: Record<Size, string> = {
  sm: "h-9 rounded-full px-4 text-xs",
  md: "h-11 rounded-full px-5 text-sm",
  lg: "h-12 rounded-full px-6 text-sm",
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = "primary",
      size = "md",
      loading,
      fullWidth,
      children,
      disabled,
      ...props
    },
    ref
  ) => {
    return (
      <motion.button
        ref={ref}
        whileTap={{ scale: disabled || loading ? 1 : 0.975 }}
        transition={{ type: "spring", stiffness: 520, damping: 34 }}
        disabled={disabled || loading}
        className={cn(
          "inline-flex select-none items-center justify-center gap-2 font-semibold tracking-tight transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg)] disabled:cursor-not-allowed",
          sizeClasses[size],
          variantClasses[variant],
          fullWidth && "w-full",
          className
        )}
        {...props}
      >
        {loading && <Loader2 className="size-4 animate-spin" />}
        {children}
      </motion.button>
    );
  }
);
Button.displayName = "Button";
