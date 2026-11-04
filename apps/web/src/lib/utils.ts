import {
  format,
  formatDistanceToNow,
  isToday,
  isYesterday,
} from "date-fns";

export function cn(
  ...values: Array<string | false | null | undefined>
): string {
  return values.filter(Boolean).join(" ");
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);

  if (parts.length === 0) return "?";

  return parts
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}

export function formatPhone(waId: string): string {
  return waId.startsWith("+") ? waId : `+${waId}`;
}

export function formatConversationTime(iso: string): string {
  const date = new Date(iso);

  if (isToday(date)) return format(date, "HH:mm");
  if (isYesterday(date)) return "Yesterday";

  return format(date, "d MMM");
}

export function formatMessageTime(iso: string): string {
  return format(new Date(iso), "HH:mm");
}

export function formatDayLabel(iso: string): string {
  const date = new Date(iso);

  if (isToday(date)) return "Today";
  if (isYesterday(date)) return "Yesterday";

  return format(date, "EEEE, d MMMM");
}

export function formatDate(iso: string): string {
  return format(new Date(iso), "d MMM yyyy");
}

export function formatRelative(iso: string): string {
  return formatDistanceToNow(new Date(iso), { addSuffix: true });
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat().format(value);
}
