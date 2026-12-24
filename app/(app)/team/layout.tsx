import { redirect } from "next/navigation";
import { requireManager } from "@/lib/supabase/require-manager";

export default async function TeamLayout({ children }: { children: React.ReactNode }) {
  const auth = await requireManager();
  if (!auth.ok) redirect("/home");

  return <>{children}</>;
}
