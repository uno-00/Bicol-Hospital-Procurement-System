"use client";

import { useEffect, useRef } from "react";
import { ChevronDown } from "lucide-react";
import { INPUT_BASE } from "@/components/ui/form";
import { cn } from "@/lib/cn";

export interface AccountOptionGroup {
  label: string;
  options: Array<{ value: string; label: string }>;
}

/**
 * Grouped account dropdown for the sign-in pages. A native, uncontrolled <select>:
 * it works with the keyboard, screen readers and phone pickers, keeps a choice made
 * before the page's JavaScript loads, and without JavaScript its form submits as a
 * plain GET request.
 */
export function AccountSelect({
  id,
  name,
  groups,
  placeholder,
  defaultValue = "",
  required = false,
  onChange,
}: {
  id: string;
  /** Omit when the select only fills another form (no standalone submit). */
  name?: string;
  groups: AccountOptionGroup[];
  placeholder: string;
  /** Pre-selects an account, e.g. one submitted before the page's scripts loaded. */
  defaultValue?: string;
  required?: boolean;
  onChange: (value: string) => void;
}) {
  const selectRef = useRef<HTMLSelectElement>(null);

  // A choice made before hydration is still in the DOM; report it so the preview follows.
  useEffect(() => {
    const value = selectRef.current?.value;

    if (value) {
      onChange(value);
    }
  }, [onChange]);

  return (
    <div className="relative">
      <select
        ref={selectRef}
        id={id}
        name={name}
        defaultValue={defaultValue}
        required={required}
        onChange={(event) => onChange(event.target.value)}
        className={cn(
          INPUT_BASE,
          "cursor-pointer appearance-none truncate pr-10 invalid:text-slate-400 [&_optgroup]:text-slate-900 [&_option]:text-slate-900 [&_option:disabled]:text-slate-400",
        )}
      >
        <option value="" disabled>
          {placeholder}
        </option>
        {groups.map((group) => (
          <optgroup key={group.label} label={group.label}>
            {group.options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden />
    </div>
  );
}
