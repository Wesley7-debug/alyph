import type { LucideIcon } from "lucide-react";
import {
  BarChart3,
  CalendarClock,
  Images,
  LayoutDashboard,
  Link2,
  MessagesSquare,
  Radio,
  Settings,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

export interface DashboardNavItem {
  label: string;
  description: string;
  icon: LucideIcon;
  to: string;
  /** Hidden from non-admins and from the overview module grid. */
  adminOnly?: boolean;
}

export interface DashboardNavSection {
  label: string;
  items: DashboardNavItem[];
}

/**
 * Single source of truth for dashboard navigation, page titles and the
 * overview module grid. Add a module once, and it appears everywhere.
 */
export const dashboardNavigation: DashboardNavSection[] = [
  {
    label: "Manage",
    items: [
      {
        label: "Overview",
        description: "Your account and this week at a glance.",
        icon: LayoutDashboard,
        to: "/dashboard",
      },
      {
        label: "Social accounts",
        description: "Connect and manage your social channels.",
        icon: Link2,
        to: "/dashboard/accounts",
      },
    ],
  },
  {
    label: "Create",
    items: [
      {
        label: "Content library",
        description: "Store, tag and recycle images and videos.",
        icon: Images,
        to: "/dashboard/content",
      },
      {
        label: "Strategies",
        description: "AI-generated weekly content strategies.",
        icon: Sparkles,
        to: "/dashboard/strategies",
      },
      {
        label: "Posts",
        description: "Drafts, scheduling and the calendar.",
        icon: CalendarClock,
        to: "/dashboard/posts",
      },
    ],
  },
  {
    label: "Grow",
    items: [
      {
        label: "Listening",
        description: "Mentions, keywords and sentiment.",
        icon: Radio,
        to: "/dashboard/listening",
      },
      {
        label: "Engagement",
        description: "Replies, approvals and autonomy rules.",
        icon: MessagesSquare,
        to: "/dashboard/engagement",
      },
      {
        label: "Analytics",
        description: "Cross-platform performance insights.",
        icon: BarChart3,
        to: "/dashboard/analytics",
      },
    ],
  },
  {
    label: "Account",
    items: [
      {
        label: "Settings",
        description: "Brands, account and publishing defaults.",
        icon: Settings,
        to: "/dashboard/settings",
      },
      {
        label: "Monitoring",
        description: "Keep-alive, worker heartbeats and queue health.",
        icon: ShieldCheck,
        to: "/dashboard/admin/monitoring",
        adminOnly: true,
      },
    ],
  },
];

export const dashboardNavItems = dashboardNavigation.flatMap(
  (section) => section.items,
);

export const dashboardPageTitles: Record<string, string> = Object.fromEntries(
  dashboardNavItems.map((item) => [item.to, item.label]),
);

export const overviewModules = dashboardNavItems.filter(
  (item) => item.to !== "/dashboard" && !item.adminOnly,
);
