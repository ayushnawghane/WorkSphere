import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { SignOutButton } from "@/components/SignOutButton";

export default async function PlatformLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: isPlatformAdmin } = await supabase.rpc("is_platform_admin");

  if (!isPlatformAdmin) {
    // Deliberately not a redirect: a platform-only account may have no
    // `profiles` row at all, so sending them into (app) would just hit
    // its own org-lookup edge cases. Show the "not authorized" state here
    // instead.
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[var(--bg)] px-6 text-center">
        <h1 className="text-lg font-semibold text-[var(--text)]">Not authorized</h1>
        <p className="max-w-xs text-sm text-[var(--text-muted)]">
          This account doesn&apos;t have platform admin access.
        </p>
        <div className="mt-2 flex flex-col gap-2">
          <Link href="/home" className="text-sm font-medium text-brand-600 dark:text-brand-300">
            Go to app
          </Link>
          <SignOutButton />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col">
      <header className="safe-top flex items-center justify-between border-b border-black/[0.06] px-5 py-4 dark:border-white/[0.06]">
        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
          Platform admin
        </p>
        <SignOutButton variant="ghost" className="px-2 py-1 text-xs" />
      </header>
      <main className="flex-1 pb-10">{children}</main>
    </div>
  );
}
