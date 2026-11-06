/**
 * Money is kept as decimal strings ("1234.50") and summed through integer
 * centavos — never floating-point arithmetic for totals or comparisons.
 */
const HUNDRED = BigInt(100);
const ZERO = BigInt(0);

export function toCentavos(value: string | number | null | undefined): bigint {
  if (value === null || value === undefined || value === "") {
    return ZERO;
  }

  const text = typeof value === "number" ? value.toFixed(2) : value.trim().replaceAll(",", "");
  const negative = text.startsWith("-");
  const [whole, fraction = ""] = (negative ? text.slice(1) : text).split(".");
  const centavos = BigInt(whole === "" ? "0" : whole) * HUNDRED + BigInt((fraction + "00").slice(0, 2));

  return negative ? -centavos : centavos;
}

export function fromCentavos(centavos: bigint): string {
  const negative = centavos < ZERO;
  const absolute = negative ? -centavos : centavos;
  const whole = absolute / HUNDRED;
  const fraction = (absolute % HUNDRED).toString().padStart(2, "0");

  return `${negative ? "-" : ""}${whole.toString()}.${fraction}`;
}

export function sumAmounts(values: Array<string | number | null | undefined>): string {
  return fromCentavos(values.reduce<bigint>((total, value) => total + toCentavos(value), ZERO));
}

export function subtractAmounts(a: string | number, b: string | number): string {
  return fromCentavos(toCentavos(a) - toCentavos(b));
}

export function multiplyAmount(amount: string | number, quantity: number): string {
  return fromCentavos(toCentavos(amount) * BigInt(Math.round(quantity)));
}

export function compareAmounts(a: string | number, b: string | number): number {
  const difference = toCentavos(a) - toCentavos(b);

  if (difference === ZERO) {
    return 0;
  }

  return difference > ZERO ? 1 : -1;
}

/** Share of `part` in `whole` as a percentage number, for display only. */
export function percentOf(part: string | number, whole: string | number): number {
  const denominator = toCentavos(whole);

  if (denominator === ZERO) {
    return 0;
  }

  // Rounded half away from zero to two decimals (BigInt division alone would truncate: 97.9166… → 97.91).
  const numerator = toCentavos(part) * BigInt(10000);
  const negative = numerator < ZERO !== denominator < ZERO;
  const n = numerator < ZERO ? -numerator : numerator;
  const d = denominator < ZERO ? -denominator : denominator;
  const rounded = (n * BigInt(2) + d) / (d * BigInt(2));

  return Number(negative ? -rounded : rounded) / 100;
}

export function isValidAmount(text: string): boolean {
  return /^\d{1,13}(\.\d{1,2})?$/.test(text.trim().replaceAll(",", ""));
}
