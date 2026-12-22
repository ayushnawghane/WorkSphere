import type { FeatureTourId } from "@/lib/tour-steps";

export type AccessLevel = "employee" | "admin" | "platform_admin";
export type GuideCategory = "Personal" | "Administration" | "Platform";

export interface UserAccessContext {
  role: "employee" | "admin";
  isPlatformAdmin: boolean;
  locationRequired: boolean;
  punchType: "app" | "selfie";
  isActive: boolean;
  branchName: string | null;
}

export interface RbacFeatureItem {
  id: string;
  title: string;
  path: string;
  category: GuideCategory;
  minAccess: AccessLevel;
  summary: string;
  canDo: string[];
  cannotDo?: string[];
  tourId?: FeatureTourId;
}

export const RBAC_FEATURES: RbacFeatureItem[] = [
  // Personal (Employee + Admin)
  {
    id: "home",
    title: "Punch In & Out",
    path: "/home",
    category: "Personal",
    minAccess: "employee",
    summary: "Record daily clock-in and clock-out using your device location and server timestamp.",
    canDo: [
      "Punch in once and punch out once per day (IST calendar day)",
      "See live elapsed time on the clock after punching in",
      "View today's holiday or approved leave banner",
      "Open unread alerts from the notification bell",
    ],
    cannotDo: [
      "Edit, backdate, or delete punch timestamps",
      "Punch outside your branch geofence when Location Check is required",
      "Punch again after already punching out for the day",
    ],
    tourId: "punch",
  },
  {
    id: "history",
    title: "Attendance History",
    path: "/history",
    category: "Personal",
    minAccess: "employee",
    summary: "Review your own monthly attendance records and worked-hours totals.",
    canDo: [
      "Filter your attendance by month and year",
      "See Present, Absent, Late, Incomplete, Holiday, and Leave statuses",
      "Check total hours worked for the selected month",
    ],
    cannotDo: [
      "View other employees' attendance history",
      "Export organization-wide payroll CSV reports",
    ],
    tourId: "history",
  },
  {
    id: "leave",
    title: "Leave Requests",
    path: "/leave",
    category: "Personal",
    minAccess: "employee",
    summary: "Apply for full-day or half-day leave and track approvals.",
    canDo: [
      "Apply for leave using active leave types configured by your org",
      "Request half-day leave on a single date",
      "View your used days vs. informational annual quota",
      "Cancel your own pending leave requests",
    ],
    cannotDo: [
      "Approve or reject leave requests",
      "Cancel requests that have already been approved or rejected",
      "Submit overlapping pending/approved requests for the same dates",
    ],
    tourId: "leave",
  },
  {
    id: "notifications",
    title: "Notifications",
    path: "/notifications",
    category: "Personal",
    minAccess: "employee",
    summary: "Track leave decisions and organization announcements.",
    canDo: [
      "Read your in-app notifications (last 50)",
      "Tap a notification to jump straight to the relevant page",
      "Mark individual notifications or all notifications as read",
    ],
    cannotDo: [
      "View notifications belonging to other users",
      "Send organization-wide broadcast notifications",
    ],
    tourId: "notifications",
  },
  {
    id: "profile",
    title: "Profile & Security",
    path: "/profile",
    category: "Personal",
    minAccess: "employee",
    summary: "Check your assigned branch, punch rules, notifications, and password.",
    canDo: [
      "View your employee code, assigned branch, location requirement, and active status",
      "Turn Web Push notifications on or off for this browser/device",
      "Change your own account password",
      "Sign out (automatically removes push registration on this device)",
    ],
    cannotDo: [
      "Change your own role, branch assignment, employee code, or location requirement",
      "Disable your own selfie requirement",
    ],
    tourId: "profile",
  },

  // Administration (Org Admin only)
  {
    id: "admin-dashboard",
    title: "Admin Dashboard",
    path: "/admin",
    category: "Administration",
    minAccess: "admin",
    summary: "Live headcount, daily punch-ins, and quick links for your organization.",
    canDo: [
      "See active employee and branch counts for your organization",
      "See how many employees have punched in today",
      "See pending leave request badge count",
    ],
    cannotDo: [
      "See metrics from any other organization",
    ],
    tourId: "admin-dashboard",
  },
  {
    id: "admin-branches",
    title: "Branches & Geofences",
    path: "/admin/branches",
    category: "Administration",
    minAccess: "admin",
    summary: "Configure office locations, geofence radius, working days, and shift times.",
    canDo: [
      "Create new branches with latitude/longitude and geofence radius (10m–50km)",
      "Edit working days and start/end times (used for Late/Absent rules)",
      "Deactivate or reactivate branches",
    ],
    cannotDo: [
      "Modify branches belonging to another organization",
    ],
    tourId: "admin-branches",
  },
  {
    id: "admin-employees",
    title: "Employees",
    path: "/admin/employees",
    category: "Administration",
    minAccess: "admin",
    summary: "Provision logins and control per-employee attendance rules.",
    canDo: [
      "Create new employee or admin logins within your organization",
      "Edit name, phone, code, branch, role, punch mode (App vs Selfie), and geofence requirement",
      "Reset another employee's password",
      "Deactivate or reactivate employee accounts",
    ],
    cannotDo: [
      "Demote your own admin role or deactivate your own account",
      "Access or manage employees in another organization",
    ],
    tourId: "admin-employees",
  },
  {
    id: "admin-holidays",
    title: "Holidays",
    path: "/admin/holidays",
    category: "Administration",
    minAccess: "admin",
    summary: "Maintain company-wide or branch-scoped holiday calendars.",
    canDo: [
      "Browse holidays by year",
      "Add or edit company-wide or branch-specific holidays",
      "Delete holidays (automatically recalculates Absent days in reports)",
    ],
    cannotDo: [
      "Attach holidays to branches outside your organization",
    ],
    tourId: "admin-holidays",
  },
  {
    id: "admin-leave-types",
    title: "Leave Types",
    path: "/admin/leave-types",
    category: "Administration",
    minAccess: "admin",
    summary: "Define categories like Casual or Sick leave with paid status and quotas.",
    canDo: [
      "Create leave types with paid/unpaid flag, color badge, and optional annual quota",
      "Edit existing leave types",
      "Deactivate or reactivate leave types",
    ],
    cannotDo: [
      "Duplicate a leave type name within the same organization",
    ],
    tourId: "admin-leave-types",
  },
  {
    id: "admin-leave-requests",
    title: "Review Leave Requests",
    path: "/admin/leave-requests",
    category: "Administration",
    minAccess: "admin",
    summary: "Approve or reject employee leave requests with optional review notes.",
    canDo: [
      "Filter requests by status, branch, or employee",
      "Approve or reject pending requests (employee is notified automatically)",
      "Include an optional note when rejecting a request",
    ],
    cannotDo: [
      "Re-decide a request that has already been approved or rejected",
      "Review leave requests from another organization",
    ],
    tourId: "admin-leave-requests",
  },
  {
    id: "admin-reports",
    title: "Attendance Reports",
    path: "/admin/reports",
    category: "Administration",
    minAccess: "admin",
    summary: "Organization-wide monthly attendance breakdowns and payroll CSV export.",
    canDo: [
      "Filter monthly attendance by branch, employee, month, and year",
      "View Present, Absent, Late, Holiday, Leave, and Total Hours per employee",
      "Export attendance reports as CSV files",
    ],
    cannotDo: [
      "Manually alter recorded punch timestamps from the report view",
      "Export attendance from other organizations",
    ],
    tourId: "admin-reports",
  },

  // Platform (Platform Admin only)
  {
    id: "platform-orgs",
    title: "Organizations",
    path: "/platform/organizations",
    category: "Platform",
    minAccess: "platform_admin",
    summary: "Multi-tenant SaaS operator console for client organizations.",
    canDo: [
      "View all client organizations and their total employee counts",
      "Create new client organizations along with their first admin login",
      "Rename organizations",
      "Suspend or reactivate organizations (notifies org admins on suspension)",
    ],
    cannotDo: [
      "View or modify tenant data outside platform administration routes",
    ],
  },
];

export function hasFeatureAccess(item: RbacFeatureItem, ctx: UserAccessContext): boolean {
  if (item.minAccess === "employee") return true;
  if (item.minAccess === "admin") return ctx.role === "admin";
  if (item.minAccess === "platform_admin") return ctx.isPlatformAdmin;
  return false;
}

export function getRoleSummaryLines(ctx: UserAccessContext): {
  title: string;
  description: string;
  badges: Array<{ label: string; tone: "brand" | "emerald" | "violet" }>;
} {
  const badges: Array<{ label: string; tone: "brand" | "emerald" | "violet" }> = [];
  if (ctx.role === "admin") {
    badges.push({ label: "Org Admin", tone: "brand" });
  } else {
    badges.push({ label: "Employee", tone: "emerald" });
  }
  if (ctx.isPlatformAdmin) {
    badges.push({ label: "Platform Admin", tone: "violet" });
  }

  if (ctx.role === "admin" && ctx.isPlatformAdmin) {
    return {
      title: "Full Organization & Platform Access",
      description:
        "You can use all employee features, manage your organization under Admin, and manage client organizations under Platform.",
      badges,
    };
  }
  if (ctx.role === "admin") {
    return {
      title: "Organization Admin Access",
      description:
        "You can use all employee features and manage branches, employees, holidays, leave, and reports inside your own organization.",
      badges,
    };
  }
  if (ctx.isPlatformAdmin) {
    return {
      title: "Employee & Platform Access",
      description:
        "You have personal attendance/leave access in this workspace plus platform-level organization management.",
      badges,
    };
  }
  return {
    title: "Employee Access",
    description:
      "You can punch in/out, review your own attendance history, apply for leave, read notifications, and manage your profile settings.",
    badges,
  };
}

export function getGlobalRestrictions(ctx: UserAccessContext): string[] {
  const items: string[] = [];

  if (ctx.role !== "admin") {
    items.push("Cannot open the Admin panel (/admin/*) or view other employees' attendance or leave.");
    items.push("Cannot create, edit, or deactivate branches, employees, holidays, or leave types.");
    items.push("Cannot approve/reject leave requests or export payroll CSV reports.");
  } else {
    items.push("Cannot view or modify data belonging to any other organization.");
    items.push("Cannot deactivate your own account or remove your own admin role.");
    items.push("Cannot re-decide a leave request once it is approved or rejected.");
  }

  if (!ctx.isPlatformAdmin) {
    items.push("Cannot access the Platform console (/platform/organizations) to create or suspend organizations.");
  }

  items.push("Cannot edit or backdate attendance timestamps — punches are validated server-side.");

  if (ctx.locationRequired) {
    items.push(
      `Your account requires being inside ${ctx.branchName ? `"${ctx.branchName}"` : "your assigned branch"}'s geofence to punch in/out.`
    );
  }
  if (ctx.punchType === "selfie") {
    items.push("Your account is set to Selfie punch mode (camera capture prompt on every punch).");
  }
  if (!ctx.isActive) {
    items.push("Your account is currently marked inactive, so punching and submitting new leave requests are blocked.");
  }

  return items;
}
