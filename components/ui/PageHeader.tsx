import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  subtitle,
  backHref,
  action,
  tourTarget,
  className,
}: {
  title: string;
  subtitle?: string;
  backHref?: string;
  action?: ReactNode;
  tourTarget?: string;
  className?: string;
}) {
  return (
    <header className={cn("flex items-start justify-between gap-3 pt-[var(--safe-top)]", className)}>
      <div className="min-w-0">
        {backHref && (
          <Link
            href={backHref}
            className="mb-1 inline-flex items-center gap-0.5 text-xs font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--text)]"
          >
            <ChevronLeft className="size-3.5" /> Back
          </Link>
        )}
        <h1
          data-tour={tourTarget}
          className="font-serif text-[26px] font-bold leading-tight tracking-tight text-[var(--text)]"
        >
          {title}
        </h1>
        {subtitle && (
          <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">{subtitle}</p>
        )}
      </div>
      {action && <div className="shrink-0 pt-0.5">{action}</div>}
    </header>
  );
}
