import type { Tone } from "@/mock/types";

/** Colour meaning is consistent everywhere: see the note in globals.css. */
export const TONE_BADGE: Record<Tone, string> = {
  neutral: "bg-slate-100 text-slate-700 ring-slate-500/15",
  brand: "bg-brand-50 text-brand-700 ring-brand-600/20",
  info: "bg-sky-50 text-sky-700 ring-sky-600/20",
  success: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  warning: "bg-amber-50 text-amber-800 ring-amber-600/25",
  danger: "bg-rose-50 text-rose-700 ring-rose-600/20",
  violet: "bg-violet-50 text-violet-700 ring-violet-600/20",
};

export const TONE_DOT: Record<Tone, string> = {
  neutral: "bg-slate-400",
  brand: "bg-brand-500",
  info: "bg-sky-500",
  success: "bg-emerald-500",
  warning: "bg-amber-500",
  danger: "bg-rose-500",
  violet: "bg-violet-500",
};

export const TONE_ICON: Record<Tone, string> = {
  neutral: "bg-slate-100 text-slate-600",
  brand: "bg-brand-50 text-brand-600",
  info: "bg-sky-50 text-sky-600",
  success: "bg-emerald-50 text-emerald-600",
  warning: "bg-amber-50 text-amber-600",
  danger: "bg-rose-50 text-rose-600",
  violet: "bg-violet-50 text-violet-600",
};

export const TONE_SOLID: Record<Tone, string> = {
  neutral: "bg-slate-500",
  brand: "bg-brand-600",
  info: "bg-sky-500",
  success: "bg-emerald-500",
  warning: "bg-amber-500",
  danger: "bg-rose-500",
  violet: "bg-violet-500",
};

export const TONE_TEXT: Record<Tone, string> = {
  neutral: "text-slate-600",
  brand: "text-brand-700",
  info: "text-sky-700",
  success: "text-emerald-700",
  warning: "text-amber-700",
  danger: "text-rose-700",
  violet: "text-violet-700",
};

/** Hex colours for charts, in the same order of meaning. */
export const CHART_COLORS = {
  brand: "#168375",
  brandLight: "#7ad8c6",
  info: "#0ea5e9",
  success: "#10b981",
  warning: "#f59e0b",
  danger: "#f43f5e",
  violet: "#8b5cf6",
  neutral: "#94a3b8",
};

export const CHART_SERIES = ["#168375", "#0ea5e9", "#8b5cf6", "#f59e0b", "#10b981", "#f43f5e", "#64748b", "#43bea9"];
