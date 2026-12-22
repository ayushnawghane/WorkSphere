export type FeatureTourId =
  | "full"
  | "punch"
  | "history"
  | "leave"
  | "notifications"
  | "profile"
  | "admin-dashboard"
  | "admin-branches"
  | "admin-employees"
  | "admin-holidays"
  | "admin-leave-types"
  | "admin-leave-requests"
  | "admin-reports";

export interface TourStep {
  id: string;
  path: string;
  target?: string;
  title: string;
  body: string;
  roles?: Array<"employee" | "admin">;
  type?: "choice";
  yesLabel?: string;
  noLabel?: string;
  skipToId?: string;
}

/** Complete onboarding walkthrough (RBAC-filtered by caller's role). */
export const TOUR_STEPS: TourStep[] = [
  {
    id: "welcome",
    path: "/home",
    title: "Welcome to WorkSphere",
    body: "Quick tour of how this app works — punching in/out, your attendance history, leave, notifications, and your Help & Access guide. Takes under a minute.",
  },
  {
    id: "punch",
    path: "/home",
    target: "punch-button",
    title: "Punch in and out",
    body: "Tap here to punch in or out. Your location is checked against your branch automatically — no manual entry, and the server records the real time.",
  },
  {
    id: "bell",
    path: "/home",
    target: "notification-bell",
    title: "Stay in the loop",
    body: "You'll be notified here — and by email — when your leave request is decided, or when an admin needs something from you.",
  },
  {
    id: "history",
    path: "/history",
    target: "history-header",
    title: "Your attendance history",
    body: "Once you punch in/out a few times, your days show up here — like \"Present · 09:02–18:05\" or \"Late\" if you're past your branch's start time.",
  },
  {
    id: "leave",
    path: "/leave",
    target: "leave-apply-button",
    title: "Request time off",
    body: "Tap here to apply for leave — pick a type and dates, e.g. \"Casual Leave, Aug 28–29\" — and track its status right on this screen.",
  },
  {
    id: "admin-choice",
    path: "/leave",
    title: "You're also an admin",
    body: "Want a full walkthrough of the admin panel, or would you rather explore it yourself?",
    roles: ["admin"],
    type: "choice",
    yesLabel: "Show me everything",
    noLabel: "I'll explore",
    skipToId: "wrapup",
  },
  {
    id: "admin-dashboard",
    path: "/admin",
    target: "admin-dashboard-header",
    title: "Admin dashboard",
    body: "Quick links to everything below, plus a live count of employees punched in today and pending leave requests.",
    roles: ["admin"],
  },
  {
    id: "admin-branches",
    path: "/admin/branches",
    target: "admin-branches-header",
    title: "Branches",
    body: "Add locations here — each has a geofence radius and working hours, used to validate punches and detect late marks.",
    roles: ["admin"],
  },
  {
    id: "admin-employees",
    path: "/admin/employees",
    target: "admin-employees-header",
    title: "Employees",
    body: "Add employees, assign them to a branch, and choose their punch type — a plain tap, or a selfie required on every punch.",
    roles: ["admin"],
  },
  {
    id: "admin-holidays",
    path: "/admin/holidays",
    target: "admin-holidays-header",
    title: "Holidays",
    body: "Company holidays you add here are excluded from \"Absent\" in everyone's reports automatically.",
    roles: ["admin"],
  },
  {
    id: "admin-leave-types",
    path: "/admin/leave-types",
    target: "admin-leave-types-header",
    title: "Leave types",
    body: "Define the leave types employees can apply against — e.g. Casual, Sick, paid or unpaid — with an optional annual quota.",
    roles: ["admin"],
  },
  {
    id: "admin-leave-requests",
    path: "/admin/leave-requests",
    target: "admin-leave-requests-header",
    title: "Leave requests",
    body: "Approve or reject requests here — the employee is notified automatically either way.",
    roles: ["admin"],
  },
  {
    id: "admin-reports",
    path: "/admin/reports",
    target: "admin-reports-header",
    title: "Reports",
    body: "A present/absent/late breakdown per employee, with CSV export for payroll.",
    roles: ["admin"],
  },
  {
    id: "wrapup",
    path: "/help",
    title: "That's it!",
    body: "Anytime you want to check what your role can and can't access — or replay a tour for a specific feature — open the Help tab here.",
  },
];

/** Targeted feature-by-feature mini-tours launched from the Help tab. */
export const FEATURE_TOURS: Record<
  Exclude<FeatureTourId, "full">,
  { label: string; roles?: Array<"employee" | "admin">; steps: TourStep[] }
> = {
  punch: {
    label: "Punch In & Out",
    steps: [
      {
        id: "feat-punch-btn",
        path: "/home",
        target: "punch-button",
        title: "One-tap punch in & out",
        body: "Tap the circle to punch in at the start of your day and again to punch out. If selfie mode is enabled for your account, the camera opens automatically before saving.",
      },
      {
        id: "feat-punch-summary",
        path: "/home",
        target: "punch-summary",
        title: "Today's recorded times",
        body: "Both timestamps are captured from the server clock (IST) so they can't be altered on the device. While punched in, you'll also see a live elapsed timer.",
      },
      {
        id: "feat-punch-bell",
        path: "/home",
        target: "notification-bell",
        title: "Quick alerts",
        body: "A red dot appears whenever you have unread notifications such as leave approvals or admin updates.",
      },
    ],
  },
  history: {
    label: "Attendance History",
    steps: [
      {
        id: "feat-history-hdr",
        path: "/history",
        target: "history-header",
        title: "Browse by month & year",
        body: "Pick any month and year below to inspect your past punches, holidays, approved leaves, and late marks.",
      },
      {
        id: "feat-history-summary",
        path: "/history",
        target: "history-summary",
        title: "Monthly totals",
        body: "See your counts for present, absent, and late days — plus incomplete punches, holidays, leave, and total hours worked.",
      },
    ],
  },
  leave: {
    label: "Leave Requests",
    steps: [
      {
        id: "feat-leave-apply",
        path: "/leave",
        target: "leave-apply-button",
        title: "Apply for leave",
        body: "Choose a leave type, start/end dates (or half day for a single date), and an optional reason. Overlapping pending or approved requests are automatically blocked.",
      },
      {
        id: "feat-leave-quota",
        path: "/leave",
        target: "leave-quota",
        title: "Annual usage overview",
        body: "Track how many days you've used per leave type this year against any informational annual quota. Pending requests can be cancelled right from the list below.",
      },
    ],
  },
  notifications: {
    label: "Notifications",
    steps: [
      {
        id: "feat-notif-hdr",
        path: "/notifications",
        target: "notifications-header",
        title: "Your notification center",
        body: "Leave decisions and important org alerts show up here alongside email and optional push notifications. Tap an item to jump directly to the related page.",
      },
    ],
  },
  profile: {
    label: "Profile & Security",
    steps: [
      {
        id: "feat-profile-card",
        path: "/profile",
        target: "profile-card",
        title: "Your account & access flags",
        body: "Review your assigned branch, whether location verification is required, and your active status.",
      },
      {
        id: "feat-profile-push",
        path: "/profile",
        target: "profile-push",
        title: "Push notifications",
        body: "Turn browser/device push alerts on or off. Signing out automatically cleans up this device's push subscription for privacy on shared devices.",
      },
      {
        id: "feat-profile-security",
        path: "/profile",
        target: "profile-security",
        title: "Password & Help",
        body: "Update your password anytime or jump into the Help & Access guide to review your role permissions.",
      },
    ],
  },
  "admin-dashboard": {
    label: "Admin Dashboard",
    roles: ["admin"],
    steps: [
      {
        id: "feat-admin-dash",
        path: "/admin",
        target: "admin-dashboard-header",
        title: "Organization overview",
        body: "Shows live counts of active employees, active branches, today's punch-ins, and pending leave requests — scoped strictly to your organization.",
      },
    ],
  },
  "admin-branches": {
    label: "Branches & Geofences",
    roles: ["admin"],
    steps: [
      {
        id: "feat-admin-branches",
        path: "/admin/branches",
        target: "admin-branches-header",
        title: "Manage branch locations",
        body: "Add or edit branch coordinates, geofence radius (10m–50km), working days, and shift start/end times. Deactivate branches you no longer use.",
      },
    ],
  },
  "admin-employees": {
    label: "Employees",
    roles: ["admin"],
    steps: [
      {
        id: "feat-admin-employees",
        path: "/admin/employees",
        target: "admin-employees-header",
        title: "Manage your team",
        body: "Create logins, assign branches and roles (Employee or Admin), toggle selfie mode or geofence requirement, reset passwords, or deactivate accounts.",
      },
    ],
  },
  "admin-holidays": {
    label: "Holidays",
    roles: ["admin"],
    steps: [
      {
        id: "feat-admin-holidays",
        path: "/admin/holidays",
        target: "admin-holidays-header",
        title: "Company holiday calendar",
        body: "Add company-wide or branch-specific holidays by year. Holidays automatically prevent employees from being marked Absent on those dates.",
      },
    ],
  },
  "admin-leave-types": {
    label: "Leave Types",
    roles: ["admin"],
    steps: [
      {
        id: "feat-admin-leave-types",
        path: "/admin/leave-types",
        target: "admin-leave-types-header",
        title: "Configure leave categories",
        body: "Set up paid or unpaid leave types, color badges, and optional annual quotas. Deactivate a type to hide it from new applications while keeping history.",
      },
    ],
  },
  "admin-leave-requests": {
    label: "Review Leave Requests",
    roles: ["admin"],
    steps: [
      {
        id: "feat-admin-leave-req",
        path: "/admin/leave-requests",
        target: "admin-leave-requests-header",
        title: "Approve or reject leave",
        body: "Filter by status, branch, or employee. Decisions notify the employee immediately in-app, by email, and via push if enabled.",
      },
    ],
  },
  "admin-reports": {
    label: "Attendance Reports",
    roles: ["admin"],
    steps: [
      {
        id: "feat-admin-reports",
        path: "/admin/reports",
        target: "admin-reports-header",
        title: "Monthly reports & CSV export",
        body: "Filter monthly present/absent/late/leave summaries by branch or employee and export formula-safe CSV files for payroll.",
      },
    ],
  },
};

export function getTourStepsForId(
  tourId: FeatureTourId,
  role: "employee" | "admin" | null
): { label: string; steps: TourStep[]; isFull: boolean } {
  if (tourId === "full") {
    return {
      label: role === "admin" ? "Full walkthrough (Admin)" : "Full walkthrough",
      steps: TOUR_STEPS.filter((step) => !step.roles || (role !== null && step.roles.includes(role))),
      isFull: true,
    };
  }
  const tour = FEATURE_TOURS[tourId];
  if (tour.roles && (!role || !tour.roles.includes(role))) {
    return { label: tour.label, steps: [], isFull: false };
  }
  return { label: tour.label, steps: tour.steps, isFull: false };
}
