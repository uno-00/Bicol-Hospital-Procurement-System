import type { ReactNode } from "react";
import { AlertCircle, CheckCircle2, ChevronRight, Info, Inbox, TriangleAlert, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import type { Tone } from "@/mock/types";

export function EmptyState({
  icon: Icon = Inbox,
  title,
  description,
  action,
  className,
  compact = false,
}: {
  icon?: LucideIcon;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
  compact?: boolean;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center text-center", compact ? "px-4 py-8" : "px-6 py-14", className)}>
      <span className="flex size-10 items-center justify-center rounded-full bg-slate-100 text-slate-400">
        <Icon className="size-5" aria-hidden />
      </span>
      <p className="mt-3 text-sm font-semibold text-slate-900">{title}</p>
      {description ? <p className="mt-1 max-w-sm text-sm text-slate-500">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton rounded-md", className)} aria-hidden />;
}

export function PageSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading">
      <div className="space-y-2">
        <Skeleton className="h-3 w-40" />
        <Skeleton className="h-7 w-72" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <Skeleton className="h-20 rounded-lg" />
      <Skeleton className="h-72 rounded-lg" />
    </div>
  );
}

const NEUTRAL_ALERT = { container: "border-slate-200 bg-slate-50/70 text-slate-800", icon: Info, iconClass: "text-slate-500" };
const ACCENT_ALERT = { container: "border-slate-200 bg-white text-slate-800" };

/** Tinted surfaces only for attention and blocked states; "good" news carries colour in its icon alone. */
const ALERT_STYLES: Record<Tone, { container: string; icon: LucideIcon; iconClass: string }> = {
  info: NEUTRAL_ALERT,
  neutral: NEUTRAL_ALERT,
  violet: NEUTRAL_ALERT,
  brand: { ...ACCENT_ALERT, icon: Info, iconClass: "text-brand-600" },
  success: { ...ACCENT_ALERT, icon: CheckCircle2, iconClass: "text-brand-600" },
  warning: { container: "border-amber-200 bg-amber-50/60 text-amber-950", icon: TriangleAlert, iconClass: "text-amber-600" },
  danger: { container: "border-red-200 bg-red-50/60 text-red-950", icon: AlertCircle, iconClass: "text-red-600" },
};

/** Dashed and neutral: for notices that something is provisional or awaiting validation — never amber. */
const PROVISIONAL_ALERT = { container: "border-dashed border-slate-300 bg-white text-slate-700", icon: Info, iconClass: "text-slate-400" };

export function Alert({
  tone = "info",
  variant,
  title,
  children,
  icon,
  action,
  className,
}: {
  tone?: Tone;
  variant?: "provisional";
  title?: ReactNode;
  children?: ReactNode;
  icon?: LucideIcon;
  action?: ReactNode;
  className?: string;
}) {
  const style = variant === "provisional" ? PROVISIONAL_ALERT : ALERT_STYLES[tone];
  const Icon = icon ?? style.icon;

  return (
    <div role={tone === "danger" ? "alert" : "status"} className={cn("flex items-start gap-3 rounded-lg border p-4 text-sm", style.container, className)}>
      <Icon className={cn("mt-0.5 size-[18px] shrink-0", style.iconClass)} aria-hidden />
      <div className="min-w-0 flex-1">
        {title ? <p className="font-semibold">{title}</p> : null}
        {children ? <div className={cn(title ? "mt-1" : "", "opacity-90")}>{children}</div> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

/** Closed-by-default explainer for policy text that most people only need once. */
export function HelpDisclosure({ title, children, className }: { title: ReactNode; children: ReactNode; className?: string }) {
  return (
    <details className={cn("group rounded-lg border border-slate-200 bg-white", className)}>
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-lg px-4 py-3 text-sm font-medium text-slate-700 hover:text-slate-900 [&::-webkit-details-marker]:hidden">
        <Info className="size-4 shrink-0 text-slate-400" aria-hidden />
        {title}
        <ChevronRight className="ml-auto size-4 shrink-0 text-slate-400 transition-transform duration-200 group-open:rotate-90" aria-hidden />
      </summary>
      <div className="px-4 pb-4 text-sm text-slate-600">{children}</div>
    </details>
  );
}

export function ProgressBar({
  value,
  max = 100,
  tone = "neutral",
  label,
  showValue = false,
  className,
}: {
  value: number;
  max?: number;
  /** Neutral by default; use "brand" only for completion toward a target, amber/red only for risk. */
  tone?: "neutral" | "brand" | "success" | "warning" | "danger" | "info";
  label?: string;
  showValue?: boolean;
  className?: string;
}) {
  const percent = max <= 0 ? 0 : Math.min(100, Math.max(0, (value / max) * 100));
  const color = { neutral: "bg-slate-400", brand: "bg-brand-500", success: "bg-brand-600", warning: "bg-amber-500", danger: "bg-red-500", info: "bg-slate-400" }[tone];

  return (
    <div className={className}>
      {label || showValue ? (
        <div className="mb-1 flex items-center justify-between text-xs text-slate-600">
          <span>{label}</span>
          {showValue ? <span className="font-medium tabular-nums">{percent.toFixed(0)}%</span> : null}
        </div>
      ) : null}
      <div className="h-1.5 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={Math.round(percent)} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
        <div className={cn("h-full animate-grow-x rounded-full transition-[width] duration-500 ease-out", color)} style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}
