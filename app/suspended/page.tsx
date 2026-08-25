import { ShieldOff } from "lucide-react";

export default function SuspendedPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[var(--bg)] px-6 text-center">
      <ShieldOff className="size-10 text-slate-400" />
      <h1 className="text-lg font-semibold text-[var(--text)]">Account suspended</h1>
      <p className="max-w-xs text-sm text-[var(--text-muted)]">
        Your organization&apos;s account has been suspended. Contact your administrator or
        support for help.
      </p>
    </div>
  );
}
