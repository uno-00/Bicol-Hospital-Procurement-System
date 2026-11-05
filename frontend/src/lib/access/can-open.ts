"use client";

import { NAV_SECTIONS } from "@/config/nav";
import { useSession } from "@/mock/session";

/**
 * The permissions a staff page needs, taken from the menu entry it sits under
 * (longest matching path). Pages outside the menu (portal, public) need none here.
 */
export function permissionsForHref(href: string): string[] | null {
  const path = href.split(/[?#]/)[0];
  let best: { href: string; anyPermission: string[] } | null = null;

  for (const section of NAV_SECTIONS) {
    for (const item of section.items) {
      if ((path === item.href || path.startsWith(item.href + "/")) && (!best || item.href.length > best.href.length)) {
        best = item;
      }
    }
  }

  return best ? best.anyPermission : null;
}

/**
 * Whether the signed-in person may open a page, so links to pages they cannot
 * open are shown as plain text instead of leading to "You don't have access".
 * UX only: the page guard and the server still decide.
 */
export function useCanOpen(): (href: string | undefined) => boolean {
  const { status, canAny } = useSession();

  return (href) => {
    if (!href) return false;
    if (status !== "signed_in" || !href.startsWith("/")) return true;

    const needed = permissionsForHref(href);

    return needed === null || canAny(needed);
  };
}
