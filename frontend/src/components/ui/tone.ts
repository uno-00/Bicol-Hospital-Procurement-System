import type { Tone } from "@/mock/types";

/**
 * Colour meaning is deliberately narrow (see globals.css). Pills stay neutral and a
 * small dot carries the meaning: teal = done, amber = someone must act on a risk,
 * red = blocked or rejected. Only blocked/rejected pills are tinted. "info" is for
 * work that is waiting or in progress; "violet" reads as neutral.
 */
const NEUTRAL_PILL = "bg-slate-50 text-slate-700 ring-slate-200";

export const TONE_BADGE: Record<Tone, string> = {
  neutral: NEUTRAL_PILL,
  brand: NEUTRAL_PILL,
  info: NEUTRAL_PILL,
  success: NEUTRAL_PILL,
  warning: NEUTRAL_PILL,
  danger: "bg-red-50 text-red-700 ring-red-200",
  violet: NEUTRAL_PILL,
};

export const TONE_DOT: Record<Tone, string> = {
  neutral: "bg-slate-300",
  brand: "bg-brand-500",
  info: "bg-slate-500",
  success: "bg-brand-600",
  warning: "bg-amber-500",
  danger: "bg-red-500",
  violet: "bg-slate-700",
};

export const TONE_ICON: Record<Tone, string> = {
  neutral: "bg-slate-100 text-slate-500",
  brand: "bg-brand-50 text-brand-700",
  info: "bg-slate-100 text-slate-600",
  success: "bg-brand-50 text-brand-700",
  warning: "bg-amber-50 text-amber-700",
  danger: "bg-red-50 text-red-600",
  violet: "bg-slate-100 text-slate-700",
};

export const TONE_SOLID: Record<Tone, string> = {
  neutral: "bg-slate-300",
  brand: "bg-brand-600",
  info: "bg-slate-500",
  success: "bg-brand-500",
  warning: "bg-amber-500",
  danger: "bg-red-500",
  violet: "bg-slate-700",
};

export const TONE_TEXT: Record<Tone, string> = {
  neutral: "text-slate-600",
  brand: "text-brand-700",
  info: "text-slate-700",
  success: "text-brand-700",
  warning: "text-amber-700",
  danger: "text-red-700",
  violet: "text-slate-800",
};

/**
 * Hex colours for charts. A single series is slate (`series`); the accent marks the
 * "actual / committed" side of a comparison; amber and red only carry meaning.
 */
export const CHART_COLORS = {
  series: "#94a3b8",
  brand: "#146a60",
  brandLight: "#7ad8c6",
  info: "#64748b",
  success: "#22a28f",
  warning: "#d97706",
  danger: "#dc2626",
  violet: "#334155",
  neutral: "#cbd5e1",
};

/** Series order alternates accent and slate shades so neighbouring series stay distinct. */
export const CHART_SERIES = ["#146a60", "#94a3b8", "#43bea9", "#475569", "#b0eadd", "#cbd5e1", "#14554e", "#64748b"];
