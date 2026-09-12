import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/cn";

/**
 * Navigation links. "quiet" (default) is for card-header actions, "View all",
 * related-record and row-action links: slate, darkening on hover. "inline" is for
 * links inside a sentence: accent colour with an underline that fades in.
 */
export function TextLink({
  href,
  children,
  arrow = false,
  variant = "quiet",
  className,
}: {
  href: string;
  children: ReactNode;
  arrow?: boolean;
  variant?: "quiet" | "inline";
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn(variant === "inline" ? "text-link" : "group/link inline-flex items-center gap-1 rounded text-sm font-medium text-slate-600 hover:text-slate-900", className)}
    >
      {children}
      {arrow ? <ArrowRight className="size-3.5 text-slate-400 transition-transform duration-150 group-hover/link:translate-x-0.5 group-hover/link:text-slate-600" aria-hidden /> : null}
    </Link>
  );
}
