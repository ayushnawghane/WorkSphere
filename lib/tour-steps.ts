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

export const TOUR_STEPS: TourStep[] = [
  {
    id: "welcome",
    path: "/home",
    title: "Welcome to WorkSphere",
    body: "Quick tour of how this app works — punching in/out, your attendance history, leave, and notifications. Takes under a minute.",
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
    path: "/profile",
    title: "That's it!",
    body: "You can replay this tour anytime from the \"How this app works\" button here on your Profile screen. You can also turn on push notifications right below it.",
  },
];
