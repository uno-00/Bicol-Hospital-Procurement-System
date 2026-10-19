"use client";

import { useId, useRef, useState, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { FileUp, UploadCloud } from "lucide-react";
import { cn } from "@/lib/cn";

export const INPUT_BASE =
  "block w-full rounded-md border-0 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm ring-1 ring-inset ring-slate-300 placeholder:text-slate-400 transition focus:outline-hidden focus:ring-2 focus:ring-inset focus:ring-brand-600 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500";

const INVALID = "ring-red-400 focus:ring-red-500";

export interface FieldProps {
  label: string;
  htmlFor?: string;
  hint?: ReactNode;
  error?: string | null;
  required?: boolean;
  children: ReactNode;
  className?: string;
}

export function Field({ label, htmlFor, hint, error, required, children, className }: FieldProps) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={htmlFor} className="block text-sm font-medium text-slate-700">
        {label}
        {required ? <span className="ml-0.5 text-red-600" aria-hidden>*</span> : null}
      </label>
      {children}
      {error ? (
        <p className="text-xs font-medium text-red-600" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-slate-500">{hint}</p>
      ) : null}
    </div>
  );
}

export function Input({ invalid, className, ...props }: InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }) {
  return <input aria-invalid={invalid || undefined} className={cn(INPUT_BASE, invalid && INVALID, className)} {...props} />;
}

export function Textarea({ invalid, className, rows = 4, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }) {
  return <textarea rows={rows} aria-invalid={invalid || undefined} className={cn(INPUT_BASE, "resize-y", invalid && INVALID, className)} {...props} />;
}

export interface SelectOption {
  value: string;
  label: string;
}

export function Select({
  options,
  placeholder,
  invalid,
  className,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { options: SelectOption[]; placeholder?: string; invalid?: boolean }) {
  return (
    <select aria-invalid={invalid || undefined} className={cn(INPUT_BASE, "pr-8", invalid && INVALID, className)} {...props}>
      {placeholder !== undefined ? <option value="">{placeholder}</option> : null}
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

export function Checkbox({ label, description, className, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: ReactNode; description?: ReactNode }) {
  const id = useId();

  return (
    <div className={cn("flex items-start gap-3", className)}>
      <input id={id} type="checkbox" className="mt-0.5 size-4 rounded border-slate-300 text-brand-600 accent-brand-600 focus:ring-brand-600" {...props} />
      <label htmlFor={id} className="text-sm">
        <span className="font-medium text-slate-800">{label}</span>
        {description ? <span className="block text-slate-500">{description}</span> : null}
      </label>
    </div>
  );
}

/** Peso amount entry. Keeps the value as a decimal string. */
export function MoneyInput({
  value,
  onChange,
  invalid,
  className,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange"> & { value: string; onChange: (value: string) => void; invalid?: boolean }) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-slate-500">₱</span>
      <input
        inputMode="decimal"
        value={value}
        onChange={(event) => onChange(event.target.value.replace(/[^\d.,]/g, ""))}
        aria-invalid={invalid || undefined}
        className={cn(INPUT_BASE, "pl-7 tabular-nums", invalid && INVALID, className)}
        {...props}
      />
    </div>
  );
}

export interface PickedFile {
  name: string;
  sizeKb: number;
  fileType: "pdf" | "docx" | "xlsx" | "jpg" | "png";
  /** The picked file itself, for uploading to the backend. */
  file?: File;
}

function fileTypeOf(name: string): PickedFile["fileType"] {
  const extension = name.split(".").pop()?.toLowerCase() ?? "";

  if (extension === "docx" || extension === "doc") return "docx";
  if (extension === "xlsx" || extension === "xls" || extension === "csv") return "xlsx";
  if (extension === "jpg" || extension === "jpeg") return "jpg";
  if (extension === "png") return "png";

  return "pdf";
}

/**
 * Drag-and-drop style picker. The picked file is kept for uploading; screens
 * on sample data keep only its name and size.
 */
export function FileDrop({ onPick, accept = ".pdf,.docx,.xlsx,.jpg,.png", hint = "PDF, DOCX, XLSX, JPG or PNG up to 10 MB" }: { onPick: (file: PickedFile) => void; accept?: string; hint?: string }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  function handleFiles(files: FileList | null) {
    const file = files?.[0];

    if (file) {
      onPick({ name: file.name, sizeKb: Math.max(1, Math.round(file.size / 1024)), fileType: fileTypeOf(file.name), file });
    }
  }

  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        handleFiles(event.dataTransfer.files);
      }}
      className={cn(
        "flex flex-col items-center justify-center rounded-lg border border-dashed px-6 py-8 text-center transition",
        dragging ? "border-slate-400 bg-slate-50" : "border-slate-300 bg-slate-50/60 hover:border-slate-400",
      )}
    >
      <UploadCloud className="size-8 text-slate-400" aria-hidden />
      <p className="mt-2 text-sm text-slate-700">
        Drag a file here, or{" "}
        <button type="button" onClick={() => inputRef.current?.click()} className="text-link">
          browse
        </button>
      </p>
      <p className="mt-1 text-xs text-slate-500">{hint}</p>
      <input ref={inputRef} type="file" accept={accept} className="sr-only" onChange={(event) => handleFiles(event.target.files)} />
    </div>
  );
}

export function FileChip({ file, onRemove }: { file: PickedFile; onRemove?: () => void }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm">
      <span className="flex min-w-0 items-center gap-2">
        <FileUp className="size-4 shrink-0 text-slate-500" aria-hidden />
        <span className="truncate font-medium text-slate-800">{file.name}</span>
        <span className="shrink-0 text-xs text-slate-500">{file.sizeKb.toLocaleString()} KB</span>
      </span>
      {onRemove ? (
        <button type="button" onClick={onRemove} className="text-xs font-medium text-slate-500 hover:text-red-600">
          Remove
        </button>
      ) : null}
    </div>
  );
}
