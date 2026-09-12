import { compareAmounts, subtractAmounts } from "@/lib/decimal";
import { cn } from "@/lib/cn";
import { formatMoney, formatMoneyCompact } from "@/lib/format";

/** "+₱400,000.00" / "−₱350,000.00" / "₱0.00" from a decimal string. */
export function signedMoney(amount: string, compact = false): string {
  const direction = compareAmounts(amount, "0");
  const absolute = direction < 0 ? subtractAmounts("0", amount) : amount;
  const text = compact ? formatMoneyCompact(absolute) : formatMoney(absolute);

  return direction > 0 ? `+${text}` : direction < 0 ? `−${text}` : text;
}

export function SignedMoney({ value, compact = false, className }: { value: string; compact?: boolean; className?: string }) {
  const direction = compareAmounts(value, "0");

  return (
    <span className={cn("tabular-nums", direction > 0 ? "text-slate-900" : direction < 0 ? "text-slate-600" : "text-slate-500", className)}>{signedMoney(value, compact)}</span>
  );
}
