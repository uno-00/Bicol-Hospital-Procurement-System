const currencyFormatter = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
});

export function formatMoney(value: string | number): string {
  const amount = typeof value === "string" ? Number(value) : value;
  if (Number.isNaN(amount)) {
    return String(value);
  }
  return currencyFormatter.format(amount);
}

export function formatLabel(code: string): string {
  return code.replaceAll("_", " ");
}
