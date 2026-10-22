import { DEMO_NOW, toDate } from "@/mock/clock";

const currency = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const compactCurrency = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  notation: "compact",
  maximumFractionDigits: 1,
});

const integer = new Intl.NumberFormat("en-PH");

const dateFormat = new Intl.DateTimeFormat("en-PH", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Manila",
});

const dateTimeFormat = new Intl.DateTimeFormat("en-PH", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Manila",
});

const timeFormat = new Intl.DateTimeFormat("en-PH", {
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Manila",
});

function toNumber(value: string | number | null | undefined): number {
  if (value === null || value === undefined || value === "") {
    return 0;
  }

  return typeof value === "number" ? value : Number(value.replaceAll(",", ""));
}

/** ₱4,850,000.00 — display only; totals are computed with src/lib/decimal.ts. */
export function formatMoney(value: string | number | null | undefined): string {
  const amount = toNumber(value);

  return Number.isNaN(amount) ? String(value) : currency.format(amount);
}

/** ₱4.9M */
export function formatMoneyCompact(value: string | number | null | undefined): string {
  const amount = toNumber(value);

  if (Number.isNaN(amount)) {
    return String(value);
  }

  // Node and browser ICU disagree on compact zero ("₱0" against "₱0.0"), which breaks hydration.
  return amount === 0 ? "₱0" : compactCurrency.format(amount);
}

export function formatNumber(value: number): string {
  return integer.format(value);
}

export function formatPercent(value: number, digits = 1): string {
  return `${value.toFixed(digits)}%`;
}

export function formatDate(value: string | null | undefined): string {
  return value ? dateFormat.format(toDate(value)) : "—";
}

export function formatDateTime(value: string | null | undefined): string {
  return value ? dateTimeFormat.format(toDate(value)) : "—";
}

export function formatTime(value: string | null | undefined): string {
  return value ? timeFormat.format(toDate(value)) : "—";
}

/** "in 3 days", "2 hours ago" — relative to the demo clock. */
export function formatRelative(value: string | null | undefined): string {
  if (!value) {
    return "—";
  }

  // Sample data is dated around the demo clock; actions taken now use the real clock.
  const reference = Math.max(Date.now(), DEMO_NOW.getTime());
  const diffMs = toDate(value).getTime() - reference;
  const future = diffMs > 0;
  const minutes = Math.round(Math.abs(diffMs) / 60_000);

  let phrase: string;

  if (minutes < 1) {
    return "just now";
  } else if (minutes < 60) {
    phrase = `${minutes} min`;
  } else if (minutes < 60 * 24) {
    const hours = Math.round(minutes / 60);
    phrase = `${hours} hour${hours === 1 ? "" : "s"}`;
  } else {
    const days = Math.round(minutes / (60 * 24));

    if (days === 1) {
      return future ? "tomorrow" : "yesterday";
    }

    phrase = days < 45 ? `${days} days` : `${Math.round(days / 30)} months`;
  }

  return future ? `in ${phrase}` : `${phrase} ago`;
}

/** "post_qualifying" → "Post qualifying" */
export function formatLabel(code: string): string {
  const text = code.replaceAll("_", " ").replaceAll(".", " ").trim();

  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function initials(name: string): string {
  const parts = name
    .replace(/^(Dr\.|Atty\.|Engr\.|Fr\.|Ms\.|Mr\.)\s+/i, "")
    .split(/\s+/)
    .filter(Boolean);

  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${formatNumber(count)} ${count === 1 ? singular : plural}`;
}
