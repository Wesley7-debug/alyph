import { Badge } from "./Badge";
import type { BadgeTone } from "./Badge";

const statuses: Record<string, { label: string; tone: BadgeTone }> = {
  OPEN: { label: "Open", tone: "brand" },
  PENDING: { label: "Pending", tone: "amber" },
  CLOSED: { label: "Closed", tone: "slate" },
  CONNECTED: { label: "Connected", tone: "brand" },
  DEMO: { label: "Demo mode", tone: "blue" },
  DISCONNECTED: { label: "Not connected", tone: "slate" },
  ERROR: { label: "Error", tone: "red" },
  APPROVED: { label: "Approved", tone: "brand" },
  REJECTED: { label: "Rejected", tone: "red" },
  DRAFT: { label: "Draft", tone: "slate" },
  PENDING_APPROVAL: { label: "Pending approval", tone: "amber" },
  MARKETING: { label: "Marketing", tone: "violet" },
  UTILITY: { label: "Utility", tone: "blue" },
  AUTHENTICATION: { label: "Authentication", tone: "amber" },
  OWNER: { label: "Owner", tone: "brand" },
  ADMIN: { label: "Admin", tone: "blue" },
  AGENT: { label: "Agent", tone: "slate" },
};

export function StatusBadge({
  status,
  className,
}: {
  status: string;
  className?: string;
}) {
  const item = statuses[status] ?? { label: status, tone: "slate" as const };

  return (
    <Badge tone={item.tone} className={className}>
      {item.label}
    </Badge>
  );
}
