import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Loader2, type LucideIcon } from "lucide-react";
import { useCanOpen } from "@/lib/access/can-open";
import { cn } from "@/lib/cn";

export type ButtonVariant = "primary" | "secondary" | "outline" | "ghost" | "danger" | "danger-outline" | "success";
export type ButtonSize = "xs" | "sm" | "md" | "lg";

/**
 * One solid accent button per view (primary). Destructive actions on a page are
 * outlined (danger-outline); solid red is kept for the final confirm in a dialog.
 * "success" is kept as an alias of primary so there is only one solid teal.
 */
const VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-brand-600 text-white shadow-sm hover:bg-brand-700 active:bg-brand-800",
  secondary: "bg-white text-slate-700 shadow-sm ring-1 ring-inset ring-slate-300 hover:bg-slate-50 hover:text-slate-900",
  outline: "bg-transparent text-slate-700 ring-1 ring-inset ring-slate-300 hover:bg-slate-50 hover:text-slate-900",
  ghost: "bg-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900",
  danger: "bg-red-600 text-white shadow-sm hover:bg-red-700 active:bg-red-800",
  "danger-outline": "bg-white text-red-700 shadow-sm ring-1 ring-inset ring-slate-300 hover:bg-red-50 hover:ring-red-300",
  success: "bg-brand-600 text-white shadow-sm hover:bg-brand-700 active:bg-brand-800",
};

const SIZES: Record<ButtonSize, string> = {
  xs: "h-7 gap-1 rounded-md px-2.5 text-xs",
  sm: "h-8 gap-1.5 rounded-md px-3 text-sm",
  md: "h-9 gap-2 rounded-md px-3.5 text-sm",
  lg: "h-11 gap-2 rounded-lg px-5 text-base",
};

const ICON_SIZES: Record<ButtonSize, string> = {
  xs: "size-3.5",
  sm: "size-4",
  md: "size-4",
  lg: "size-5",
};

const BASE =
  "inline-flex shrink-0 items-center justify-center whitespace-nowrap font-medium transition-[color,background-color,box-shadow,transform] duration-150 active:translate-y-px focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 disabled:shadow-none disabled:ring-1 disabled:ring-inset disabled:ring-slate-200";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: LucideIcon;
  iconRight?: LucideIcon;
  loading?: boolean;
}

export function buttonClasses(variant: ButtonVariant = "primary", size: ButtonSize = "md", className?: string): string {
  return cn(BASE, VARIANTS[variant], SIZES[size], className);
}

export function Button({
  variant = "primary",
  size = "md",
  icon: Icon,
  iconRight: IconRight,
  loading = false,
  className,
  children,
  type = "button",
  disabled,
  ...rest
}: ButtonProps) {
  return (
    <button type={type} className={buttonClasses(variant, size, className)} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {loading ? <Loader2 className={cn(ICON_SIZES[size], "animate-spin")} aria-hidden /> : Icon ? <Icon className={ICON_SIZES[size]} aria-hidden /> : null}
      {children}
      {IconRight && !loading ? <IconRight className={ICON_SIZES[size]} aria-hidden /> : null}
    </button>
  );
}

export interface LinkButtonProps {
  href: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: LucideIcon;
  iconRight?: LucideIcon;
  className?: string;
  children: ReactNode;
}

export function LinkButton({ href, variant = "primary", size = "md", icon: Icon, iconRight: IconRight, className, children }: LinkButtonProps) {
  const canOpen = useCanOpen();

  // No button to a page this person cannot open.
  if (!canOpen(href)) return null;

  return (
    <Link href={href} className={buttonClasses(variant, size, className)}>
      {Icon ? <Icon className={ICON_SIZES[size]} aria-hidden /> : null}
      {children}
      {IconRight ? <IconRight className={ICON_SIZES[size]} aria-hidden /> : null}
    </Link>
  );
}

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: LucideIcon;
  label: string;
  size?: "sm" | "md";
}

export function IconButton({ icon: Icon, label, size = "md", className, type = "button", ...rest }: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-600",
        size === "sm" ? "size-8" : "size-9",
        className,
      )}
      {...rest}
    >
      <Icon className={size === "sm" ? "size-4" : "size-5"} aria-hidden />
    </button>
  );
}
