import { toCentavos } from "@/lib/decimal";

const ONES = [
  "",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
  "thirteen",
  "fourteen",
  "fifteen",
  "sixteen",
  "seventeen",
  "eighteen",
  "nineteen",
];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const SCALES = ["", "thousand", "million", "billion", "trillion"];

function belowThousand(value: number): string {
  const hundreds = Math.floor(value / 100);
  const rest = value % 100;
  const parts: string[] = [];

  if (hundreds > 0) {
    parts.push(`${ONES[hundreds]} hundred`);
  }

  if (rest > 0) {
    parts.push(rest < 20 ? ONES[rest] : `${TENS[Math.floor(rest / 10)]}${rest % 10 > 0 ? `-${ONES[rest % 10]}` : ""}`);
  }

  return parts.join(" ");
}

function integerInWords(value: number): string {
  if (value === 0) {
    return "zero";
  }

  const groups: string[] = [];
  let remaining = value;
  let scale = 0;

  while (remaining > 0) {
    const group = remaining % 1000;

    if (group > 0) {
      groups.unshift(`${belowThousand(group)}${SCALES[scale] ? ` ${SCALES[scale]}` : ""}`);
    }

    remaining = Math.floor(remaining / 1000);
    scale += 1;
  }

  return groups.join(" ");
}

/** "Three million six hundred thousand pesos only" — for the printed certificate. */
export function amountInWords(amount: string): string {
  const centavos = toCentavos(amount);
  const hundred = BigInt(100);
  const pesos = Number(centavos / hundred);
  const cents = Number(centavos % hundred);
  const words = `${integerInWords(pesos)} peso${pesos === 1 ? "" : "s"}${cents > 0 ? ` and ${String(cents).padStart(2, "0")}/100` : ""} only`;

  return words.charAt(0).toUpperCase() + words.slice(1);
}
