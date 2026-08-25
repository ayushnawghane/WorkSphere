"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Plus, Users, Ban, RotateCcw, Pencil } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { Sheet } from "@/components/ui/Sheet";
import { Field, inputClass } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { OrganizationForm, type OrganizationFormValues } from "@/components/platform/OrganizationForm";
import { formatDate } from "@/lib/utils";
import type { Organization } from "@/lib/database.types";

interface OrganizationWithCount extends Organization {
  employee_count: number;
}

export default function PlatformOrganizationsPage() {
  const { show } = useToast();
  const [organizations, setOrganizations] = useState<OrganizationWithCount[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [renaming, setRenaming] = useState<OrganizationWithCount | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const fetchOrganizations = async () => {
    const res = await fetch("/api/platform/organizations");
    const data = await res.json();
    setOrganizations(data.organizations ?? []);
    setLoading(false);
  };

  useEffect(() => {
    fetchOrganizations();
  }, []);

  const createOrg = async (values: OrganizationFormValues) => {
    setSubmitting(true);
    const res = await fetch("/api/platform/organizations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });
    const data = await res.json();
    setSubmitting(false);
    if (!res.ok) {
      show(data.msg || "Something went wrong.", "error");
      return;
    }
    show("Organization created", "success");
    setCreateOpen(false);
    fetchOrganizations();
  };

  const saveRename = async () => {
    if (!renaming) return;
    setSubmitting(true);
    const res = await fetch(`/api/platform/organizations/${renaming.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: renameValue }),
    });
    const data = await res.json();
    setSubmitting(false);
    if (!res.ok) {
      show(data.msg || "Something went wrong.", "error");
      return;
    }
    show("Organization renamed", "success");
    setRenaming(null);
    fetchOrganizations();
  };

  const toggleActive = async (org: OrganizationWithCount) => {
    const nextActive = !org.is_active;
    if (!confirm(`${nextActive ? "Reactivate" : "Suspend"} "${org.name}"?`)) return;

    const res = await fetch(`/api/platform/organizations/${org.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_active: nextActive }),
    });
    const data = await res.json();
    if (!res.ok) {
      show(data.msg || "Something went wrong.", "error");
      return;
    }
    show(nextActive ? "Organization reactivated" : "Organization suspended", "success");
    fetchOrganizations();
  };

  return (
    <div className="flex flex-col gap-5 px-5 pt-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-[var(--text)]">Organizations</h1>
        <button
          onClick={() => setCreateOpen(true)}
          className="flex items-center gap-1.5 rounded-full bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700"
        >
          <Plus className="size-3.5" /> Create
        </button>
      </div>

      <div className="flex flex-col gap-2.5">
        {loading ? (
          Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-20 w-full rounded-2xl" />)
        ) : organizations.length === 0 ? (
          <p className="py-10 text-center text-sm text-[var(--text-muted)]">No organizations yet.</p>
        ) : (
          organizations.map((org) => (
            <motion.div key={org.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <Card className="flex items-start justify-between gap-3 p-4">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold text-[var(--text)]">{org.name}</p>
                    {!org.is_active && (
                      <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-600 dark:bg-rose-500/10 dark:text-rose-400">
                        Suspended
                      </span>
                    )}
                  </div>
                  <p className="mt-1 flex items-center gap-1 text-xs text-[var(--text-muted)]">
                    <Users className="size-3" />
                    {org.employee_count} employee{org.employee_count === 1 ? "" : "s"} · created{" "}
                    {formatDate(org.created_at)}
                  </p>
                </div>
                <div className="flex shrink-0 gap-1">
                  <button
                    onClick={() => {
                      setRenaming(org);
                      setRenameValue(org.name);
                    }}
                    className="rounded-full p-2 text-slate-400 hover:bg-black/5 hover:text-slate-600 dark:hover:bg-white/10"
                    aria-label="Rename"
                  >
                    <Pencil className="size-4" />
                  </button>
                  <button
                    onClick={() => toggleActive(org)}
                    className="rounded-full p-2 text-slate-400 hover:bg-black/5 hover:text-slate-600 dark:hover:bg-white/10"
                    aria-label={org.is_active ? "Suspend" : "Reactivate"}
                  >
                    {org.is_active ? <Ban className="size-4" /> : <RotateCcw className="size-4" />}
                  </button>
                </div>
              </Card>
            </motion.div>
          ))
        )}
      </div>

      <Sheet open={createOpen} title="Create organization" onClose={() => setCreateOpen(false)}>
        <OrganizationForm submitting={submitting} onSubmit={createOrg} />
      </Sheet>

      <Sheet open={Boolean(renaming)} title="Rename organization" onClose={() => setRenaming(null)}>
        <div className="flex flex-col gap-3">
          <Field label="Organization name">
            <input
              className={inputClass}
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              required
            />
          </Field>
          <Button fullWidth loading={submitting} onClick={saveRename}>
            Save
          </Button>
        </div>
      </Sheet>
    </div>
  );
}
