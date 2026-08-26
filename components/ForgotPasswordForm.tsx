"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Mail, MapPin, ArrowLeft, CheckCircle2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/Button";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email) return;

    setLoading(true);
    const supabase = createClient();
    await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setLoading(false);
    // Always show the same result, whether or not the email is registered
    // — this page shouldn't reveal which emails have accounts.
    setSent(true);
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
        {sent ? (
          <div className="flex flex-col items-center text-center">
            <div className="flex size-14 items-center justify-center rounded-2xl bg-emerald-600 text-white">
              <CheckCircle2 className="size-7" />
            </div>
            <h1 className="mt-4 text-xl font-bold text-slate-900 dark:text-white">Check your email</h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              If an account exists for {email}, a password reset link is on its way.
            </p>
            <Link
              href="/login"
              className="mt-6 flex items-center gap-1.5 text-sm font-medium text-brand-600 dark:text-brand-300"
            >
              <ArrowLeft className="size-4" /> Back to sign in
            </Link>
          </div>
        ) : (
          <>
            <div className="flex flex-col items-center text-center">
              <div className="flex size-14 items-center justify-center rounded-2xl bg-brand-600 text-white shadow-glow">
                <MapPin className="size-7" />
              </div>
              <h1 className="mt-4 text-xl font-bold text-slate-900 dark:text-white">Reset your password</h1>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Enter your email and we&apos;ll send you a reset link
              </p>
            </div>

            <form onSubmit={submit} className="mt-8 space-y-4">
              <div className="relative flex items-center rounded-2xl border border-slate-200 bg-slate-50 px-3 transition-colors focus-within:border-brand-500 focus-within:bg-white dark:border-white/10 dark:bg-white/5 dark:focus-within:bg-white/10">
                <Mail className="size-4 text-slate-400" />
                <input
                  type="email"
                  autoComplete="username"
                  placeholder="Work email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-transparent px-3 py-3 text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-white"
                />
              </div>

              <Button type="submit" fullWidth loading={loading} className="mt-2">
                {loading ? "Sending…" : "Send reset link"}
              </Button>

              <Link
                href="/login"
                className="flex items-center justify-center gap-1.5 text-sm font-medium text-slate-500 dark:text-slate-400"
              >
                <ArrowLeft className="size-4" /> Back to sign in
              </Link>
            </form>
          </>
        )}
      </motion.div>
    </div>
  );
}
