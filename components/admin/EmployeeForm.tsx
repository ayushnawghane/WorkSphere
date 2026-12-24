"use client";

import { useState } from "react";
import { Field, inputClass } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { formatHours } from "@/lib/schedule";
import { todayLocalDate } from "@/lib/utils";
import type { Branch, Shift } from "@/lib/database.types";

export interface EmployeeWithEmail {
  id: string;
  email: string | null;
  employee_code: string;
  full_name: string;
  phone: string | null;
  branch_id: string | null;
  manager_id: string | null;
  manager_name: string | null;
  shift_id: string | null;
  shift_name: string | null;
  role: "employee" | "admin";
  punch_type: "app" | "selfie";
  location_required: boolean;
  is_active: boolean;
  start_date: string;
  end_date: string | null;
  field_visits_enabled: boolean;
}

export interface EmployeeFormValues {
  email: string;
  password: string;
  full_name: string;
  phone: string;
  employee_code: string;
  branch_id: string;
  manager_id: string;
  shift_id: string;
  role: "employee" | "admin";
  punch_type: "app" | "selfie";
  location_required: boolean;
  start_date: string;
  /** Only sent for someone who has been deactivated. */
  end_date: string;
  field_visits_enabled: boolean;
}

export function EmployeeForm({
  initial,
  branches,
  employees,
  shifts,
  submitting,
  onSubmit,
}: {
  initial?: EmployeeWithEmail | null;
  branches: Branch[];
  /** Everyone in the organization, to choose a manager from. */
  employees: EmployeeWithEmail[];
  shifts: Shift[];
  submitting: boolean;
  onSubmit: (values: EmployeeFormValues) => void;
}) {
  const [values, setValues] = useState<EmployeeFormValues>({
    email: initial?.email ?? "",
    password: "",
    full_name: initial?.full_name ?? "",
    phone: initial?.phone ?? "",
    employee_code: initial?.employee_code ?? "",
    branch_id: initial?.branch_id ?? "",
    manager_id: initial?.manager_id ?? "",
    shift_id: initial?.shift_id ?? "",
    role: initial?.role ?? "employee",
    punch_type: initial?.punch_type ?? "app",
    location_required: initial?.location_required ?? true,
    start_date: initial?.start_date ?? todayLocalDate(),
    end_date: initial?.end_date ?? "",
    field_visits_enabled: initial?.field_visits_enabled ?? false,
  });

  const isEdit = Boolean(initial);
  // A manager who has since been deactivated stays in the list for the
  // people who still have them, so the field shows what is saved.
  const managers = employees.filter(
    (e) => e.id !== initial?.id && (e.is_active || e.id === initial?.manager_id)
  );

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(values);
      }}
      className="flex flex-col gap-3"
    >
      {!isEdit && (
        <>
          <Field label="Email">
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
        </>
      )}

      <Field label="Full name">
        <input
          className={inputClass}
          value={values.full_name}
          onChange={(e) => setValues((v) => ({ ...v, full_name: e.target.value }))}
          required
        />
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Phone">
          <input
            className={inputClass}
            type="tel"
            value={values.phone}
            onChange={(e) => setValues((v) => ({ ...v, phone: e.target.value }))}
          />
        </Field>
        <Field label="Employee code">
          <input
            className={inputClass}
            value={values.employee_code}
            onChange={(e) => setValues((v) => ({ ...v, employee_code: e.target.value }))}
            required
          />
        </Field>
      </div>

      <Field label="Start date" hint="Attendance, leave and payroll count from this day.">
        <input
          className={inputClass}
          type="date"
          value={values.start_date}
          onChange={(e) => setValues((v) => ({ ...v, start_date: e.target.value }))}
          required
        />
      </Field>

      {initial && !initial.is_active && (
        <Field label="Last working day" hint="Nothing after this day is counted.">
          <input
            className={inputClass}
            type="date"
            min={values.start_date}
            max={todayLocalDate()}
            value={values.end_date}
            onChange={(e) => setValues((v) => ({ ...v, end_date: e.target.value }))}
          />
        </Field>
      )}

      <Field label="Branch">
        <select
          className={inputClass}
          value={values.branch_id}
          onChange={(e) => setValues((v) => ({ ...v, branch_id: e.target.value }))}
        >
          <option value="">No branch</option>
          {branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      </Field>

      <Field label="Shift" hint={isEdit ? "A change applies from today. Past days keep the old shift." : undefined}>
        <select
          className={inputClass}
          value={values.shift_id}
          onChange={(e) => setValues((v) => ({ ...v, shift_id: e.target.value }))}
        >
          <option value="">Branch hours</option>
          {shifts
            .filter((s) => s.is_active || s.id === initial?.shift_id)
            .map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}, {formatHours({ start: s.start_time, end: s.end_time })}
                {s.is_active ? "" : " (switched off)"}
              </option>
            ))}
        </select>
      </Field>

      <Field label="Manager" hint="Approves this person's leave and attendance corrections. Without one, admins do.">
        <select
          className={inputClass}
          value={values.manager_id}
          onChange={(e) => setValues((v) => ({ ...v, manager_id: e.target.value }))}
        >
          <option value="">No manager</option>
          {managers.map((m) => (
            <option key={m.id} value={m.id}>
              {m.full_name} ({m.employee_code}){m.is_active ? "" : ", inactive"}
            </option>
          ))}
        </select>
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Role">
          <select
            className={inputClass}
            value={values.role}
            onChange={(e) => setValues((v) => ({ ...v, role: e.target.value as "employee" | "admin" }))}
          >
            <option value="employee">Employee</option>
            <option value="admin">Admin</option>
          </select>
        </Field>
        <Field label="Punch-in type">
          <select
            className={inputClass}
            value={values.punch_type}
            onChange={(e) => setValues((v) => ({ ...v, punch_type: e.target.value as "app" | "selfie" }))}
          >
            <option value="app">App (one tap)</option>
            <option value="selfie">Selfie</option>
          </select>
        </Field>
      </div>

      <label className="flex items-center gap-2 text-sm text-[var(--text)]">
        <input
          type="checkbox"
          checked={values.location_required}
          onChange={(e) => setValues((v) => ({ ...v, location_required: e.target.checked }))}
          className="size-4 rounded accent-brand-600"
        />
        Require being at the branch to punch in/out
      </label>

      <label className="flex items-center gap-2 text-sm text-[var(--text)]">
        <input
          type="checkbox"
          checked={values.field_visits_enabled}
          onChange={(e) => setValues((v) => ({ ...v, field_visits_enabled: e.target.checked }))}
          className="size-4 rounded accent-brand-600"
        />
        Can log field visits
      </label>
      {values.field_visits_enabled && values.location_required && (
        <p className="-mt-1 text-[11px] text-[var(--text-muted)]">
          If they start or end the day at a client&apos;s site, switch off the branch check above so they can punch from
          there.
        </p>
      )}

      <Button type="submit" fullWidth loading={submitting} className="mt-2">
        {isEdit ? "Save changes" : "Add employee"}
      </Button>
    </form>
  );
}
