"use client";

import { useState } from "react";
import { Field, inputClass } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";

export interface OrganizationFormValues {
  organization_name: string;
  full_name: string;
  email: string;
  password: string;
}

export function OrganizationForm({
  submitting,
  onSubmit,
}: {
  submitting: boolean;
  onSubmit: (values: OrganizationFormValues) => void;
}) {
  const [values, setValues] = useState<OrganizationFormValues>({
    organization_name: "",
    full_name: "",
    email: "",
    password: "",
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(values);
      }}
      className="flex flex-col gap-3"
    >
      <Field label="Organization name">
        <input
          className={inputClass}
          value={values.organization_name}
          onChange={(e) => setValues((v) => ({ ...v, organization_name: e.target.value }))}
          required
        />
      </Field>
      <p className="-mt-1 text-xs text-[var(--text-muted)]">
        This creates the org&apos;s first admin login — they can invite/create the rest of their
        team from their own admin panel afterward.
      </p>
      <Field label="Admin's full name">
        <input
          className={inputClass}
          value={values.full_name}
          onChange={(e) => setValues((v) => ({ ...v, full_name: e.target.value }))}
          required
        />
      </Field>
      <Field label="Admin's email">
        <input
          className={inputClass}
          type="email"
          value={values.email}
          onChange={(e) => setValues((v) => ({ ...v, email: e.target.value }))}
          required
        />
      </Field>
      <Field label="Temporary password">
        <input
          className={inputClass}
          type="text"
          minLength={6}
          value={values.password}
          onChange={(e) => setValues((v) => ({ ...v, password: e.target.value }))}
          required
        />
      </Field>

      <Button type="submit" fullWidth loading={submitting} className="mt-2">
        Create organization
      </Button>
    </form>
  );
}
