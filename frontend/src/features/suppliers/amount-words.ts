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

function underThousand(value: number): string {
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

/** "Eleven million nine hundred eighty thousand pesos only" — as written on the bid form. */
export function pesosInWords(amount: string): string {
  const centavos = toCentavos(amount);
  let whole = Number(centavos / BigInt(100));
  const cents = Number(centavos % BigInt(100));

  if (whole === 0 && cents === 0) {
    return "Zero pesos";
  }

  const words: string[] = [];
  let scale = 0;

  while (whole > 0 && scale < SCALES.length) {
    const chunk = whole % 1000;

    if (chunk > 0) {
      words.unshift(`${underThousand(chunk)}${SCALES[scale] ? ` ${SCALES[scale]}` : ""}`);
    }

    whole = Math.floor(whole / 1000);
    scale += 1;
  }

  const text = `${words.length > 0 ? words.join(" ") : "zero"} pesos${cents > 0 ? ` and ${String(cents).padStart(2, "0")}/100` : ""} only`;

  return text.charAt(0).toUpperCase() + text.slice(1);
}
