import Link from "next/link";
import { Building2, Users, ShieldOff } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { createAdminClient, fetchAllPages } from "@/lib/supabase/admin";

export default async function PlatformDashboardPage() {
  const admin = createAdminClient();

  const [{ data: organizations }, profiles] = await Promise.all([
    admin.from("organizations").select("id, is_active"),
    fetchAllPages(async (page, pageSize) => {
      const { data, error } = await admin
        .from("profiles")
        .select("id")
        .range((page - 1) * pageSize, page * pageSize - 1);
      if (error) throw error;
      return data ?? [];
    }),
  ]);

  const totalOrgs = organizations?.length ?? 0;
  const activeOrgs = organizations?.filter((o) => o.is_active).length ?? 0;
  const suspendedOrgs = totalOrgs - activeOrgs;

  return (
    <div className="flex flex-col gap-6 px-5 pt-6">
      <h1 className="text-2xl font-bold text-[var(--text)]">Dashboard</h1>

      <div className="grid grid-cols-3 gap-3">
        <Card className="flex flex-col items-center gap-0.5 py-4">
          <span className="text-xl font-bold text-brand-600 dark:text-brand-300">{totalOrgs}</span>
          <span className="text-[11px] text-[var(--text-muted)]">Organizations</span>
        </Card>
        <Card className="flex flex-col items-center gap-0.5 py-4">
          <span className="text-xl font-bold text-emerald-600 dark:text-emerald-400">{profiles.length}</span>
          <span className="text-[11px] text-[var(--text-muted)]">Total employees</span>
        </Card>
        <Card className="flex flex-col items-center gap-0.5 py-4">
          <span className="text-xl font-bold text-rose-600 dark:text-rose-400">{suspendedOrgs}</span>
          <span className="text-[11px] text-[var(--text-muted)]">Suspended</span>
        </Card>
      </div>

      <Link href="/platform/organizations">
        <Card className="flex items-center gap-3 p-4 transition-colors hover:bg-black/[0.02] dark:hover:bg-white/[0.03]">
          <div className="flex size-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-300">
            <Building2 className="size-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-[var(--text)]">Organizations</p>
            <p className="text-xs text-[var(--text-muted)]">Create and manage client accounts</p>
          </div>
        </Card>
      </Link>

      <div className="flex flex-col gap-1 text-xs text-[var(--text-muted)]">
        <div className="flex items-center gap-1.5">
          <Users className="size-3.5" /> {activeOrgs} active organization{activeOrgs === 1 ? "" : "s"}
        </div>
        <div className="flex items-center gap-1.5">
          <ShieldOff className="size-3.5" /> {suspendedOrgs} suspended
        </div>
      </div>
    </div>
  );
}
