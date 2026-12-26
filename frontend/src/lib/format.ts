export function cx(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(" ");
}

export function formatINR(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return "—";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: value % 1 === 0 ? 0 : 2,
  }).format(value);
}

export function asDate(value: string | Date): Date {
  if (value instanceof Date) return value;
  // Backend timestamps are UTC. Treat timezone-less ISO values as UTC, not browser-local.
  const normalized = /(?:Z|[+-]\d\d:\d\d)$/.test(value) ? value : `${value}Z`;
  return new Date(normalized);
}

export function isRecent(value: string | null | undefined, minutes: number): boolean {
  if (!value) return false;
  const date = asDate(value);
  if (Number.isNaN(date.getTime())) return false;
  return Date.now() - date.getTime() < minutes * 60 * 1000;
}

export function formatDateTimeIST(value: string | null | undefined): string {
  if (!value) return "—";
  const date = asDate(value);
  if (Number.isNaN(date.getTime())) return "—";
  return `${new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  }).format(date)} IST`;
}

export function formatTimeIST(value: string | null | undefined): string {
  if (!value) return "—";
  const date = asDate(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  }).format(date);
}

export function formatDateIST(value: string | null | undefined): string {
  if (!value) return "—";
  const date = asDate(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(date);
}

export function formatRelativeTime(value: string | null | undefined, now = new Date()): string {
  if (!value) return "No activity";
  const date = asDate(value);
  if (Number.isNaN(date.getTime())) return "—";
  const seconds = Math.round((date.getTime() - now.getTime()) / 1000);
  const absolute = Math.abs(seconds);
  const formatter = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

  if (absolute < 60) return "just now";
  if (absolute < 3600) return formatter.format(Math.round(seconds / 60), "minute");
  if (absolute < 86400) return formatter.format(Math.round(seconds / 3600), "hour");
  if (absolute < 604800) return formatter.format(Math.round(seconds / 86400), "day");
  return formatDateIST(value);
}

export function humanize(value: string | null | undefined): string {
  if (!value) return "—";
  const acronyms: Record<string, string> = {
    ai: "AI",
    api: "API",
    awb: "AWB",
    cod: "COD",
    ndr: "NDR",
    rto: "RTO",
    tms: "TMS",
  };
  return value
    .toLowerCase()
    .split("_")
    .filter(Boolean)
    .map((part) => acronyms[part] || part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function formatMinutes(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return "—";
  if (value > 0 && value < 1) return "<1 min";
  if (Number.isInteger(value)) return `${value} min`;
  return `${value.toFixed(1)} min`;
}

export function initials(name: string | null | undefined): string {
  if (!name) return "OP";
  const parts = name.trim().split(/\s+/).slice(0, 2);
  return parts.map((part) => part[0]?.toUpperCase() || "").join("") || "OP";
}
