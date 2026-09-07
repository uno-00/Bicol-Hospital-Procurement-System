const STATUS_STYLES: Record<string, string> = {
  draft: "bg-zinc-100 text-zinc-700",
  open: "bg-emerald-100 text-emerald-800",
  closed: "bg-zinc-200 text-zinc-600",
  submitted: "bg-blue-100 text-blue-800",
  endorsed: "bg-indigo-100 text-indigo-800",
  approved: "bg-emerald-100 text-emerald-800",
  returned: "bg-amber-100 text-amber-900",
  rejected: "bg-red-100 text-red-800",
  consolidated: "bg-teal-100 text-teal-800",
  generated: "bg-teal-100 text-teal-800",
};

export function StatusBadge({ status }: { status: string }) {
  const style = STATUS_STYLES[status] ?? "bg-zinc-100 text-zinc-700";

  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${style}`}
    >
      {status.replaceAll("_", " ")}
    </span>
  );
}
