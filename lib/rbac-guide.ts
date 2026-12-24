import type { FeatureTourId } from "@/lib/tour-steps";

export type AccessLevel = "employee" | "visitor" | "manager" | "admin" | "platform_admin";
export type GuideCategory = "Personal" | "Team" | "Administration" | "Platform";

export interface UserAccessContext {
  role: "employee" | "admin";
  /** At least one active employee reports to them. */
  isManager: boolean;
  /** An admin has switched on field visits for them. */
  logsVisits: boolean;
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
      "Punch in and out once per shift. A night shift counts for the day it starts",
      "See live elapsed time on the clock after punching in",
      "View today's holiday or approved leave banner",
      "See your shift for today and the next 7 days",
      "Get a reminder if you miss a punch",
      "Open unread alerts from the notification bell",
    ],
    cannotDo: [
      "Change punch times directly (request a correction from History instead)",
      "Punch outside your branch geofence when Location Check is required",
      "Punch again after already punching out for the shift",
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
      "Request a correction for a missed or wrong punch in the last 30 days",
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
      "See your days left, including days carried over from last year",
      "Apply for more than your balance: the extra days are leave without pay",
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
    summary: "Track decisions, shift changes and punch reminders.",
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

  {
    id: "visits",
    title: "Field Visits",
    path: "/visits",
    category: "Personal",
    minAccess: "visitor",
    summary: "Record the clients you visit, with a photo and the place.",
    canDo: [
      "Check in at a client with their name, a photo and an optional note",
      "Check out when you leave",
      "See your latest visits",
    ],
    cannotDo: [
      "Check in without a photo or your location",
      "Use a visit in place of a punch: you still punch in and out for the day",
    ],
    tourId: "visits",
  },

  // Team (anyone set as somebody's manager)
  {
    id: "team",
    title: "Your Team",
    path: "/team",
    category: "Team",
    minAccess: "manager",
    summary: "See who is in and approve requests from the people who report to you.",
    canDo: [
      "See who is in right now",
      "Change your team's shifts and days off on the roster",
      "Approve or reject your team's leave requests and attendance corrections",
      "View your team's monthly attendance",
      "See your team's field visits",
    ],
    cannotDo: [
      "See anyone who isn't assigned to you as their manager",
      "Approve your own requests",
      "Create or edit the shifts themselves",
    ],
    tourId: "team",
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
      "See how many leave requests and corrections are pending",
    ],
    cannotDo: [
      "See metrics from any other organization",
    ],
    tourId: "admin-dashboard",
  },
  {
    id: "admin-live",
    title: "Who's In",
    path: "/admin/live",
    category: "Administration",
    minAccess: "admin",
    summary: "A live view of who is in, late, not in yet, on leave, done or off.",
    canDo: [
      "Filter by status or branch, and search by name or code",
      "Keep it open: it refreshes every 30 seconds",
      "See people still working last night's shift",
    ],
    tourId: "admin-live",
  },
  {
    id: "admin-shifts",
    title: "Shifts & Reminders",
    path: "/admin/shifts",
    category: "Administration",
    minAccess: "admin",
    summary: "Define working hours other than a branch's own, and when to remind people about a missed punch.",
    canDo: [
      "Create shifts with a name, hours and working days, including ones that end the next morning",
      "Give someone a usual shift from Employees, starting today",
      "Turn punch reminders on or off and choose how many minutes to wait",
    ],
    cannotDo: ["Delete a shift (switch it off instead, so past days keep their hours)"],
    tourId: "admin-shifts",
  },
  {
    id: "admin-roster",
    title: "Roster",
    path: "/admin/roster",
    category: "Administration",
    minAccess: "admin",
    summary: "Change anyone's shift or give a day off for particular dates.",
    canDo: [
      "See everyone's shifts for a week, with leave and holidays",
      "Change up to 31 days at a time, from today onward",
    ],
    cannotDo: ["Change days that have already passed"],
    tourId: "admin-roster",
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
      "Edit name, phone, code, branch, shift, manager, role, punch mode (App vs Selfie), and geofence requirement",
      "Check leave balances and add or remove days with a note",
      "Import up to 500 people from a CSV file or rows pasted from a spreadsheet",
      "Set start dates, and choose who can log field visits",
      "Reset another employee's password",
      "Deactivate someone with their last working day, or reactivate them",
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
    summary: "Define categories like Casual or Sick leave, yearly limits and carry-over.",
    canDo: [
      "Create leave types with paid/unpaid flag, color badge, and optional yearly limit",
      "Set how many unused days carry over to the next leave year",
      "Choose January to December or April to March as the leave year",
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
    id: "admin-corrections",
    title: "Attendance Corrections",
    path: "/admin/corrections",
    category: "Administration",
    minAccess: "admin",
    summary: "Approve or reject requests to fix a missed or wrong punch.",
    canDo: [
      "Compare the recorded and requested times",
      "Approve a request, which updates attendance and reports",
      "Reject a request with an optional note",
    ],
    cannotDo: ["Undo an approved correction (the employee can request another)"],
    tourId: "admin-corrections",
  },
  {
    id: "admin-reports",
    title: "Attendance Reports",
    path: "/admin/reports",
    category: "Administration",
    minAccess: "admin",
    summary: "Organization-wide monthly attendance, day by day, with CSV export.",
    canDo: [
      "Filter monthly attendance by branch, employee, month, and year",
      "View Present, Absent, Late, Holiday, Leave, Unpaid Leave, and Total Hours per employee",
      "Export attendance reports as CSV files",
    ],
    cannotDo: [
      "Manually alter recorded punch timestamps from the report view",
      "Export attendance from other organizations",
    ],
    tourId: "admin-reports",
  },
  {
    id: "admin-payroll",
    title: "Payroll",
    path: "/admin/payroll",
    category: "Administration",
    minAccess: "admin",
    summary: "Days to pay and overtime for a month, one row per person.",
    canDo: [
      "See payable days, absences, paid and unpaid leave, late marks, hours and overtime",
      "Open the days to check, such as a missing punch-out",
      "Set how much extra time counts as overtime",
      "Export one row per person as CSV",
    ],
    cannotDo: ["Work out salary amounts or payslips"],
    tourId: "admin-payroll",
  },
  {
    id: "admin-visits",
    title: "Field Visits",
    path: "/admin/visits",
    category: "Administration",
    minAccess: "admin",
    summary: "Client visits by date and person, with photo, times and place.",
    canDo: [
      "Look up to 31 days at a time, by name or branch",
      "Open the photo, or the check-in and check-out places on a map",
      "Export visits as CSV",
    ],
    cannotDo: ["See where people are between visits: only check-in and check-out are recorded"],
    tourId: "admin-visits",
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
  if (item.minAccess === "visitor") return ctx.logsVisits;
  if (item.minAccess === "manager") return ctx.isManager && ctx.role !== "admin";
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
    badges.push({ label: ctx.isManager ? "Manager" : "Employee", tone: "emerald" });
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
        "You can use all employee features and manage branches, employees, shifts, holidays, leave, and reports inside your own organization.",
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
  if (ctx.isManager) {
    return {
      title: "Manager Access",
      description:
        "You can use all employee features, see your team's attendance, and approve their leave and corrections under Team.",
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
    items.push(
      ctx.isManager
        ? "Cannot open the Admin panel (/admin/*) or view anyone outside your own team."
        : "Cannot open the Admin panel (/admin/*) or view other employees' attendance or leave."
    );
    items.push("Cannot create, edit, or deactivate branches, employees, shifts, holidays, or leave types.");
    items.push(
      ctx.isManager
        ? "Cannot approve your own requests or export payroll CSV reports."
        : "Cannot approve/reject leave requests or export payroll CSV reports."
    );
  } else {
    items.push("Cannot view or modify data belonging to any other organization.");
    items.push("Cannot deactivate your own account or remove your own admin role.");
    items.push("Cannot re-decide a leave request once it is approved or rejected.");
  }

  if (!ctx.isPlatformAdmin) {
    items.push("Cannot access the Platform console (/platform/organizations) to create or suspend organizations.");
  }

  items.push("Cannot change attendance times directly — a correction has to be requested and approved.");

  if (ctx.locationRequired) {
    items.push(
      `Your account requires being inside ${ctx.branchName ? `"${ctx.branchName}"` : "your assigned branch"}'s geofence to punch in/out.`
    );
  }
  if (ctx.punchType === "selfie") {
    items.push("Your account is set to Selfie punch mode, so you can't punch in or out without taking a photo.");
  }
  if (!ctx.isActive) {
    items.push("Your account is currently marked inactive, so punching and submitting new leave requests are blocked.");
  }

  return items;
}
