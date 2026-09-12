"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { AlertCircle, CheckCircle2, Info, TriangleAlert, X } from "lucide-react";
import { cn } from "@/lib/cn";

type ToastKind = "success" | "error" | "info" | "warning";

interface ToastItem {
  id: number;
  kind: ToastKind;
  title: string;
  message?: string;
  leaving?: boolean;
}

interface ToastApi {
  success: (title: string, message?: string) => void;
  error: (title: string, message?: string) => void;
  info: (title: string, message?: string) => void;
  warning: (title: string, message?: string) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

const STYLES: Record<ToastKind, { icon: typeof Info; className: string }> = {
  success: { icon: CheckCircle2, className: "text-brand-600" },
  error: { icon: AlertCircle, className: "text-red-600" },
  info: { icon: Info, className: "text-slate-500" },
  warning: { icon: TriangleAlert, className: "text-amber-600" },
};

const EXIT_MS = 160;

function lifetime(kind: ToastKind): number {
  return kind === "error" ? 7000 : 4500;
}

/** Toasts ease in, pause while hovered or focused, and fade out instead of vanishing. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const counter = useRef(0);
  const timers = useRef(new Map<number, number>());

  const clearTimer = useCallback((id: number) => {
    const timer = timers.current.get(id);

    if (timer !== undefined) {
      window.clearTimeout(timer);
      timers.current.delete(id);
    }
  }, []);

  const dismiss = useCallback(
    (id: number) => {
      clearTimer(id);
      setToasts((items) => items.map((item) => (item.id === id ? { ...item, leaving: true } : item)));
      window.setTimeout(() => setToasts((items) => items.filter((item) => item.id !== id)), EXIT_MS);
    },
    [clearTimer],
  );

  const schedule = useCallback(
    (id: number, kind: ToastKind) => {
      clearTimer(id);
      timers.current.set(
        id,
        window.setTimeout(() => dismiss(id), lifetime(kind)),
      );
    },
    [clearTimer, dismiss],
  );

  const push = useCallback(
    (kind: ToastKind, title: string, message?: string) => {
      counter.current += 1;
      const id = counter.current;
      setToasts((items) => [...items.slice(-3), { id, kind, title, message }]);
      schedule(id, kind);
    },
    [schedule],
  );

  const api = useMemo<ToastApi>(
    () => ({
      success: (title, message) => push("success", title, message),
      error: (title, message) => push("error", title, message),
      info: (title, message) => push("info", title, message),
      warning: (title, message) => push("warning", title, message),
    }),
    [push],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-0 z-[60] flex flex-col items-center gap-2 p-4 sm:items-end">
        {toasts.map((toast) => {
          const style = STYLES[toast.kind];
          const Icon = style.icon;

          return (
            <div
              key={toast.id}
              role="status"
              onMouseEnter={() => clearTimer(toast.id)}
              onMouseLeave={() => (toast.leaving ? undefined : schedule(toast.id, toast.kind))}
              onFocus={() => clearTimer(toast.id)}
              onBlur={() => (toast.leaving ? undefined : schedule(toast.id, toast.kind))}
              className={cn(
                "pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-lg border border-slate-200 bg-white p-4 shadow-popover",
                toast.leaving ? "animate-toast-out" : "animate-toast-in",
              )}
            >
              <Icon className={cn("mt-0.5 size-5 shrink-0", style.className)} aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-900">{toast.title}</p>
                {toast.message ? <p className="mt-0.5 text-sm text-slate-600">{toast.message}</p> : null}
              </div>
              <button type="button" onClick={() => dismiss(toast.id)} className="rounded p-0.5 text-slate-400 hover:text-slate-700" aria-label="Dismiss notification">
                <X className="size-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const context = useContext(ToastContext);

  if (!context) {
    throw new Error("useToast must be used inside ToastProvider");
  }

  return context;
}
