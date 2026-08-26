"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Lock, MapPin, AlertCircle, ArrowLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/Button";

export function ResetPasswordForm() {
  const router = useRouter();
  const [status, setStatus] = useState<"checking" | "ready" | "invalid">("checking");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const supabase = createClient();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setStatus("ready");
    });

    // The recovery session is often already established by the time this
    // effect runs (detectSessionInUrl processes the link during client
    // init) — the listener above catches it if not.
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) setStatus("ready");
    });

    const timeout = setTimeout(() => setStatus((s) => (s === "checking" ? "invalid" : s)), 4000);

    return () => {
      subscription.unsubscribe();
      clearTimeout(timeout);
    };
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");

    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    setLoading(true);
    const supabase = createClient();
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setLoading(false);

    if (updateError) {
      setError(updateError.message);
      return;
    }

    router.replace("/login");
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-br from-brand-900 via-brand-700 to-brand-500 p-6">
      <div className="pointer-events-none absolute -left-24 -top-24 size-72 rounded-full bg-white/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 -right-16 size-80 rounded-full bg-accent-500/20 blur-3xl" />

      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: "easeOut" }}
        className="relative w-full max-w-sm rounded-3xl border border-white/15 bg-white/95 p-8 shadow-2xl backdrop-blur-xl dark:bg-slate-900/90"
      >
        <div className="flex flex-col items-center text-center">
          <div className="flex size-14 items-center justify-center rounded-2xl bg-brand-600 text-white shadow-glow">
            <MapPin className="size-7" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-slate-900 dark:text-white">Set a new password</h1>
        </div>

        {status === "checking" && (
          <p className="mt-8 text-center text-sm text-slate-500 dark:text-slate-400">Checking your reset link…</p>
        )}

        {status === "invalid" && (
          <div className="mt-8 flex flex-col items-center gap-3 text-center">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              This reset link is invalid or has expired.
            </p>
            <Link href="/forgot-password" className="text-sm font-medium text-brand-600 dark:text-brand-300">
              Request a new one
            </Link>
          </div>
        )}

        {status === "ready" && (
          <form onSubmit={submit} className="mt-8 space-y-4">
            <div className="relative flex items-center rounded-2xl border border-slate-200 bg-slate-50 px-3 transition-colors focus-within:border-brand-500 focus-within:bg-white dark:border-white/10 dark:bg-white/5 dark:focus-within:bg-white/10">
              <Lock className="size-4 text-slate-400" />
              <input
                type="password"
                autoComplete="new-password"
                placeholder="New password"
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-transparent px-3 py-3 text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-white"
              />
            </div>

            {error && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                className="flex items-center gap-2 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-600 dark:bg-rose-500/10 dark:text-rose-400"
              >
                <AlertCircle className="size-4 shrink-0" />
                {error}
              </motion.div>
            )}

            <Button type="submit" fullWidth loading={loading} className="mt-2">
              {loading ? "Updating…" : "Update password"}
            </Button>

            <Link
              href="/login"
              className="flex items-center justify-center gap-1.5 text-sm font-medium text-slate-500 dark:text-slate-400"
            >
              <ArrowLeft className="size-4" /> Back to sign in
            </Link>
          </form>
        )}
      </motion.div>
    </div>
  );
}
