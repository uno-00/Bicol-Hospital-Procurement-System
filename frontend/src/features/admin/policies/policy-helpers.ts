import { formatDate } from "@/lib/format";
import { DEMO_TODAY } from "@/mock/clock";
import type { Policy, PolicyDraft, PolicyRule, PolicyVersion } from "@/mock/modules/admin/types";
import { formatRuleValue, isoDate, latestVersion, shiftDate } from "../lib";

/** Human-readable differences between two rule sets (added, removed, changed). */
export function ruleChanges(previous: PolicyRule[], next: PolicyRule[]): string[] {
  const before = new Map(previous.map((rule) => [rule.parameter, rule]));
  const after = new Map(next.map((rule) => [rule.parameter, rule]));
  const changes: string[] = [];

  for (const rule of next) {
    const old = before.get(rule.parameter);

    if (!old) {
      changes.push(`Added “${rule.label}”: ${formatRuleValue(rule)}`);
    } else if (old.value !== rule.value) {
      changes.push(`“${rule.label}”: ${formatRuleValue(old)} → ${formatRuleValue(rule)}`);
    }
  }

  for (const rule of previous) {
    if (!after.has(rule.parameter)) {
      changes.push(`Removed “${rule.label}”`);
    }
  }

  return changes;
}

/** Next version number for a policy, counting versions and every draft ever prepared. */
export function nextVersionNumber(policy: Policy, drafts: PolicyDraft[]): number {
  const numbers = [...policy.versions.map((version) => version.version), ...drafts.filter((draft) => draft.policyId === policy.id).map((draft) => draft.version)];

  return Math.max(0, ...numbers) + 1;
}

/** First day of the month after the demo "today" — the usual effective date for a new version. */
export function firstOfNextMonth(): string {
  const [year, month] = DEMO_TODAY.split("-").map(Number);

  return month === 12 ? isoDate(year + 1, 0, 1) : isoDate(year, month, 1);
}

export function effectiveRange(version: Pick<PolicyVersion, "effectiveFrom" | "effectiveTo">): string {
  if (version.effectiveTo && version.effectiveTo < version.effectiveFrom) {
    return `Never took effect (was due ${formatDate(version.effectiveFrom)})`;
  }

  return version.effectiveTo ? `${formatDate(version.effectiveFrom)} – ${formatDate(version.effectiveTo)}` : `From ${formatDate(version.effectiveFrom)}`;
}

/**
 * The versions of a policy after a draft is activated. The version in force is
 * superseded from the new effective date (or keeps applying until then if the
 * new version starts later); nothing is overwritten.
 */
export function versionsAfterActivation(current: PolicyVersion[], created: PolicyVersion): PolicyVersion[] {
  const dayBefore = shiftDate(created.effectiveFrom, -1);
  const future = created.effectiveFrom > DEMO_TODAY;

  const updated = current.map((version): PolicyVersion => {
    if (version.status === "scheduled") {
      if (version.effectiveFrom < created.effectiveFrom) {
        return { ...version, effectiveTo: version.effectiveTo && version.effectiveTo < dayBefore ? version.effectiveTo : dayBefore };
      }

      return { ...version, status: "superseded", effectiveTo: dayBefore };
    }

    if (version.status === "active") {
      const end = version.effectiveTo && version.effectiveTo < dayBefore ? version.effectiveTo : dayBefore;

      return future ? { ...version, effectiveTo: end } : { ...version, status: "superseded", effectiveTo: end };
    }

    return version;
  });

  return [...updated, created];
}

/** The version a new draft copies its rules from: the latest one (scheduled if any, else in force). */
export function baseVersionFor(policy: Policy): PolicyVersion | undefined {
  return latestVersion(policy);
}
