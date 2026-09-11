import { Activity, ArrowLeftRight, BadgeCheck, Fingerprint, Flag, Landmark, Layers, ScrollText, ShieldCheck, Wallet, type LucideIcon } from "lucide-react";
import type { ReportCategory, ReportSlug } from "@/mock/modules/reports/types";

export const REPORT_ICONS: Record<ReportSlug, LucideIcon> = {
  "procurement-pipeline": Activity,
  "ppmp-vs-app-variance": ArrowLeftRight,
  "budget-utilization": Wallet,
  "supplier-compliance": BadgeCheck,
  "red-flags": Flag,
  "audit-trail": ScrollText,
};

export const CATEGORY_ICONS: Record<ReportCategory, LucideIcon> = {
  operational: Layers,
  budget: Landmark,
  compliance: ShieldCheck,
  audit: Fingerprint,
};
