import { redirect } from "next/navigation";
import { BottomNav } from "@/components/BottomNav";
import { TourProvider } from "@/components/tour/TourProvider";
import { createClient } from "@/lib/supabase/server";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", user.id)
      .single();

    if (profile) {
      const { data: organization } = await supabase
        .from("organizations")
        .select("is_active")
        .eq("id", profile.organization_id)
        .single();

      if (organization && !organization.is_active) redirect("/suspended");
    }
  }

  return (
    <TourProvider>
      <div className="mx-auto flex min-h-screen max-w-md flex-col sm:border-x sm:border-[var(--border)]">
        <main className="flex-1 pb-28">{children}</main>
        <BottomNav />
      </div>
    </TourProvider>
  );
}
