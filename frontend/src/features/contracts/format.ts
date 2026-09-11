import { toDate } from "@/mock/clock";

const LONG_DATE = new Intl.DateTimeFormat("en-PH", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Manila" });

/** "2 September 2026" — for official letters. */
export function formatLongDate(value: string | null | undefined): string {
  return value ? LONG_DATE.format(toDate(value)) : "—";
}

const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
const SCALES = ["", "Thousand", "Million", "Billion"];

function belowThousand(value: number): string {
  const parts: string[] = [];
  const hundreds = Math.floor(value / 100);
  const rest = value % 100;

  if (hundreds > 0) {
    parts.push(`${ONES[hundreds]} Hundred`);
  }

  if (rest > 0) {
    parts.push(rest < 20 ? ONES[rest] : `${TENS[Math.floor(rest / 10)]}${rest % 10 ? `-${ONES[rest % 10]}` : ""}`);
  }

  return parts.join(" ");
}

/** "912500.00" → "Nine Hundred Twelve Thousand Five Hundred Pesos Only". */
export function amountInWords(amount: string): string {
  const [wholeText, fraction = ""] = amount.replaceAll(",", "").split(".");
  let whole = Number.parseInt(wholeText || "0", 10);
  const words: string[] = [];
  let scale = 0;

  if (whole === 0) {
    words.push("Zero");
  }

  while (whole > 0 && scale < SCALES.length) {
    const chunk = whole % 1000;

    if (chunk > 0) {
      words.unshift(`${belowThousand(chunk)}${SCALES[scale] ? ` ${SCALES[scale]}` : ""}`);
    }

    whole = Math.floor(whole / 1000);
    scale += 1;
  }

  const centavos = `${fraction}00`.slice(0, 2);

  return `${words.join(" ")} Pesos${centavos === "00" ? " Only" : ` and ${centavos}/100`}`;
}

/** Whole days from `from` to `to` (dates or timestamps; negative when `to` is earlier). */
export function daysBetween(from: string, to: string): number {
  return Math.round((toDate(to.slice(0, 10)).getTime() - toDate(from.slice(0, 10)).getTime()) / 86_400_000);
}

/** Adds whole days to a YYYY-MM-DD date (seed-independent, no clock). */
export function addDays(date: string, days: number): string {
  const base = toDate(date.slice(0, 10));
  const next = new Date(base.getTime() + days * 86_400_000);

  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(next);
}
