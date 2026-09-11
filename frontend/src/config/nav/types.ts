import type { LucideIcon } from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Shown when the user holds any of these permissions. */
  anyPermission: string[];
  /** Also mark the item active for these path prefixes. */
  match?: string[];
}

export interface NavSection {
  id: string;
  label: string;
  order: number;
  items: NavItem[];
}
