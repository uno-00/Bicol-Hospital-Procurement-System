import { Activity, ArrowLeftRight, BadgeCheck, Flag, ScrollText, Wallet, type LucideIcon } from "lucide-react";
import type { ReportSlug } from "@/mock/modules/reports/types";

export const REPORT_ICONS: Record<ReportSlug, LucideIcon> = {
  "procurement-pipeline": Activity,
  "ppmp-vs-app-variance": ArrowLeftRight,
  "budget-utilization": Wallet,
  "supplier-compliance": BadgeCheck,
  "red-flags": Flag,
  "audit-trail": ScrollText,
};
