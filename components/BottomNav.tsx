"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { Home, History, CalendarOff, User, ShieldCheck, HelpCircle } from "lucide-react";
import { cn } from "@/lib/utils";

const BASE_ITEMS = [
  { href: "/home", label: "Home", icon: Home },
  { href: "/history", label: "History", icon: History },
  { href: "/leave", label: "Leave", icon: CalendarOff },
  { href: "/profile", label: "Profile", icon: User },
  { href: "/help", label: "Help", icon: HelpCircle },
];

const ADMIN_ITEM = { href: "/admin", label: "Admin", icon: ShieldCheck };

export function BottomNav() {
  const pathname = usePathname();
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    fetch("/api/attendance/today")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => setIsAdmin(data?.profile?.role === "admin"))
      .catch(() => setIsAdmin(false));
  }, []);

  const items = isAdmin ? [...BASE_ITEMS.slice(0, 3), ADMIN_ITEM, ...BASE_ITEMS.slice(3)] : BASE_ITEMS;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-[calc(var(--safe-bottom)+14px)]">
      <nav
        aria-label="Primary"
        className="nav-pill-dark pointer-events-auto flex w-full max-w-[360px] items-center justify-between rounded-full p-1.5 shadow-elevated"
      >
        {items.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              aria-label={label}
              aria-current={active ? "page" : undefined}
              title={label}
              className="relative flex h-11 flex-1 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            >
              {active && (
                <motion.span
                  layoutId="bottom-nav-pill"
                  className="absolute inset-0.5 mx-auto aspect-square max-h-10 rounded-full bg-white shadow-soft"
                  transition={{ type: "spring", stiffness: 520, damping: 36 }}
                />
              )}
              <Icon
                className={cn(
                  "relative size-[19px] transition-colors",
                  active
                    ? "text-[#1D1C1C]"
                    : "text-white/65 hover:text-white"
                )}
                strokeWidth={active ? 2.2 : 1.7}
              />
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
