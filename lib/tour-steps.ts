/** Who a step is for. A manager is an employee with people reporting to them. */
export type TourAudience = "employee" | "manager" | "admin";

export type FeatureTourId =
  | "full"
  | "punch"
  | "history"
  | "leave"
  | "notifications"
  | "profile"
  | "visits"
  | "team"
  | "admin-dashboard"
  | "admin-live"
  | "admin-shifts"
  | "admin-roster"
  | "admin-branches"
  | "admin-employees"
  | "admin-holidays"
  | "admin-leave-types"
  | "admin-leave-requests"
  | "admin-corrections"
  | "admin-reports"
  | "admin-payroll"
  | "admin-visits";

export interface TourStep {
  id: string;
  path: string;
  target?: string;
  title: string;
  body: string;
  roles?: TourAudience[];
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
    body: "Once you punch in/out a few times, your days show up here — like \"Present · 09:02–18:05\" or \"Late\" if you're past your shift's start time. Missed a punch? Request a correction from here.",
  },
  {
    id: "leave",
    path: "/leave",
    target: "leave-apply-button",
    title: "Request time off",
    body: "Tap here to apply for leave — pick a type and dates, e.g. \"Casual Leave, Aug 28–29\" — and track its status right on this screen. You'll see your days left, and a warning if any day would be without pay.",
  },
  {
    id: "team",
    path: "/team",
    target: "team-header",
    title: "Your team",
    body: "People report to you, so this is where you see who is in, plan their shifts, and approve their leave and attendance corrections.",
    roles: ["manager"],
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
    id: "admin-live",
    path: "/admin/live",
    target: "admin-live-header",
    title: "Who's in",
    body: "A live view of who is in, late, not in yet, on leave or done. Leave it open and it keeps itself up to date.",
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
    body: "Add employees one by one or import a whole list, assign them to a branch and a manager, and choose their punch type — a plain tap, or a selfie required on every punch.",
    roles: ["admin"],
  },
  {
    id: "admin-shifts",
    path: "/admin/shifts",
    target: "admin-shifts-header",
    title: "Shifts and reminders",
    body: "Add shifts for people who don't follow their branch's hours, night shifts included. This is also where you set when people are reminded about a missed punch.",
    roles: ["admin"],
  },
  {
    id: "admin-roster",
    path: "/admin/roster",
    target: "admin-roster-header",
    title: "Roster",
    body: "Tap a day to change someone's shift or give them a day off. They are told straight away.",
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
    body: "Define the leave types employees can apply against — e.g. Casual, Sick, paid or unpaid — with a yearly limit and how many unused days carry over. You also pick the leave year here.",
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
    id: "admin-corrections",
    path: "/admin/corrections",
    target: "admin-corrections-header",
    title: "Attendance corrections",
    body: "When someone forgets to punch, they ask for the day to be fixed. Approving updates their attendance and the reports.",
    roles: ["admin"],
  },
  {
    id: "admin-reports",
    path: "/admin/reports",
    target: "admin-reports-header",
    title: "Reports",
    body: "A present/absent/late breakdown per employee, day by day, with CSV export.",
    roles: ["admin"],
  },
  {
    id: "admin-payroll",
    path: "/admin/payroll",
    target: "admin-payroll-header",
    title: "Payroll",
    body: "Payable days, leave and overtime for the month, one row per person. Anything that needs a look before you pay is listed on the person.",
    roles: ["admin"],
  },
  {
    id: "admin-visits",
    path: "/admin/visits",
    target: "admin-visits-header",
    title: "Field visits",
    body: "Client visits with a photo, times and place. Switch this on for each person in Employees.",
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
  { label: string; roles?: TourAudience[]; steps: TourStep[] }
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
        body: "Pick any month and year below to inspect your past punches, holidays, approved leaves, and late marks. Use Request correction on a day from the last 30 days if its times are wrong.",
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
        title: "Your leave balance",
        body: "See the days you have left for each leave type, including days carried over from last year. Leave above your balance is allowed, but those days are without pay.",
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
  visits: {
    label: "Field Visits",
    steps: [
      {
        id: "feat-visits",
        path: "/visits",
        target: "visits-header",
        title: "Visiting a client",
        body: "Enter the client, take a photo of the site and you are checked in. Check out when you leave. Your location is recorded only at those two moments.",
      },
    ],
  },
  team: {
    label: "Your Team",
    roles: ["manager"],
    steps: [
      {
        id: "feat-team",
        path: "/team",
        target: "team-header",
        title: "Your team at a glance",
        body: "See who is in today, then open Leave requests, Corrections, Roster, Attendance, or Field visits. Only people assigned to you as their manager appear here.",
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
  "admin-live": {
    label: "Who's In",
    roles: ["admin"],
    steps: [
      {
        id: "feat-admin-live",
        path: "/admin/live",
        target: "admin-live-header",
        title: "Everyone, right now",
        body: "Tap a count to see only those people. People still on last night's shift are included. The page refreshes every 30 seconds.",
      },
    ],
  },
  "admin-shifts": {
    label: "Shifts & Reminders",
    roles: ["admin"],
    steps: [
      {
        id: "feat-admin-shifts",
        path: "/admin/shifts",
        target: "admin-shifts-header",
        title: "Set up shifts",
        body: "Add a shift with its hours and working days, then give it to people from Employees. Below, choose how long to wait before reminding someone about a missed punch.",
      },
    ],
  },
  "admin-roster": {
    label: "Roster",
    roles: ["admin"],
    steps: [
      {
        id: "feat-admin-roster",
        path: "/admin/roster",
        target: "admin-roster-header",
        title: "Plan the week",
        body: "Tap a day to set another shift or a day off for one date or a range. A dot marks days that differ from the person's usual shift.",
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
        body: "Create logins or import a list, assign branches, managers and roles (Employee or Admin), check or adjust leave balances, toggle selfie mode or geofence requirement, reset passwords, or deactivate accounts.",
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
        body: "Set up paid or unpaid leave types, color badges, yearly limits and carry-over. Pick January to December or April to March as the leave year. Deactivate a type to hide it from new applications while keeping history.",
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
  "admin-corrections": {
    label: "Attendance Corrections",
    roles: ["admin"],
    steps: [
      {
        id: "feat-admin-corrections",
        path: "/admin/corrections",
        target: "admin-corrections-header",
        title: "Fix missed punches",
        body: "Compare the recorded and requested times, then approve or reject. The original times are kept with the request.",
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
        body: "Filter monthly present/absent/late/leave summaries, with unpaid leave days, by branch or employee and export formula-safe CSV files.",
      },
    ],
  },
  "admin-payroll": {
    label: "Payroll",
    roles: ["admin"],
    steps: [
      {
        id: "feat-admin-payroll",
        path: "/admin/payroll",
        target: "admin-payroll-header",
        title: "Days to pay",
        body: "Payable days are every day of the month, less absences and unpaid leave. Open the days to check first, set the overtime limit below, then export.",
      },
    ],
  },
  "admin-visits": {
    label: "Field Visits",
    roles: ["admin"],
    steps: [
      {
        id: "feat-admin-visits",
        path: "/admin/visits",
        target: "admin-visits-header",
        title: "Who went where",
        body: "Pick the dates to see each visit with its photo, times, note and place on a map. Export them as CSV.",
      },
    ],
  },
};

export function getTourStepsForId(
  tourId: FeatureTourId,
  role: TourAudience | null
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
