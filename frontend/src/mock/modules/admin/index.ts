import { routes } from "@/config/routes";
import { formatDate } from "@/lib/format";
import { defineSource, type MockModule } from "@/mock/module-types";
import { officeName } from "@/mock/people";
import { ADMIN_AUDIT_EVENTS, ADMIN_NOTIFICATIONS } from "./data-audit";
import { OFFICE_HEADS, ROLE_OVERRIDES } from "./data-org";
import { MODULE_SWITCHES, NOTIFICATION_DELIVERIES } from "./data-platform";
import { POLICIES, POLICY_DRAFTS } from "./data-policies";
import { HOLIDAYS, NUMBERING_SCHEMES, REFERENCE_LISTS } from "./data-reference";
import { USER_ACCOUNTS } from "./data-users";
import type { Holiday, ModuleSwitch, NotificationDelivery, NumberingScheme, Policy, PolicyDraft, ReferenceList, UserAccount } from "./types";
import { policyDraftWorkflow } from "./workflows";

const CHANNEL_LABELS: Record<NotificationDelivery["channel"], string> = { in_app: "In-app", email: "Email", sms: "SMS" };

/**
 * Administration: identity (staff accounts and role assignments), legal
 * policy versions, reference data, numbering, holidays, module switches and
 * the notification delivery log.
 *
 * Only policy drafts are registered with their workflow: a draft waiting for
 * activation is real work. Account lifecycle actions are always available on
 * an active account, so registering them would flood the administrator's work
 * queue — accounts are registered for search only, and their workflow is
 * listed in Admin → Workflows from ADMIN_WORKFLOWS.
 */
export const adminModule: MockModule = {
  id: "admin",
  label: "Administration",
  seed: {
    collections: {
      userAccounts: USER_ACCOUNTS,
      roleOverrides: ROLE_OVERRIDES,
      officeHeads: OFFICE_HEADS,
      policies: POLICIES,
      policyDrafts: POLICY_DRAFTS,
      referenceLists: REFERENCE_LISTS,
      numberingSchemes: NUMBERING_SCHEMES,
      holidays: HOLIDAYS,
      moduleSwitches: MODULE_SWITCHES,
      notificationDeliveries: NOTIFICATION_DELIVERIES,
    },
    notifications: ADMIN_NOTIFICATIONS,
    audit: ADMIN_AUDIT_EVENTS,
  },
  sources: [
    defineSource<PolicyDraft>({
      collection: "policyDrafts",
      entityLabel: "Policy draft version",
      moduleLabel: "Administration",
      viewPermission: "policy.policy.view",
      workflow: policyDraftWorkflow,
      title: (record) => `${record.policyTitle} — draft version ${record.version}`,
      reference: (record) => record.number,
      href: (record) => `${routes.adminPolicies}?policy=${record.policyId}`,
      searchText: (record) => `${record.policyCode} ${record.changeNote}`,
    }),
    defineSource<Policy>({
      collection: "policies",
      entityLabel: "Policy",
      moduleLabel: "Administration",
      viewPermission: "policy.policy.view",
      title: (record) => record.title,
      reference: (record) => record.code,
      href: (record) => `${routes.adminPolicies}?policy=${record.id}`,
      searchText: (record) => `${record.category} ${record.description} ${record.openDecision ?? ""}`,
    }),
    defineSource<UserAccount>({
      collection: "userAccounts",
      entityLabel: "User account",
      moduleLabel: "Administration",
      viewPermission: "identity.user.view",
      title: (record) => record.name,
      reference: (record) => record.email,
      href: (record) => routes.adminUser(record.id),
      searchText: (record) => `${record.position} ${record.number} ${officeName(record.officeId)}`,
    }),
    defineSource<ReferenceList>({
      collection: "referenceLists",
      entityLabel: "Controlled list",
      moduleLabel: "Administration",
      viewPermission: "policy.reference.manage",
      title: (record) => record.name,
      reference: (record) => record.code,
      href: (record) => `${routes.adminReferenceData}?tab=lists&list=${record.id}`,
      searchText: (record) => record.items.map((item) => `${item.code} ${item.label}`).join(" "),
    }),
    defineSource<NumberingScheme>({
      collection: "numberingSchemes",
      entityLabel: "Numbering scheme",
      moduleLabel: "Administration",
      viewPermission: "policy.numbering.manage",
      title: (record) => record.name,
      reference: (record) => record.code,
      href: (record) => `${routes.adminReferenceData}?tab=numbering&scheme=${record.id}`,
      searchText: (record) => `${record.formatTemplate} ${record.prefix}`,
    }),
    defineSource<Holiday>({
      collection: "holidays",
      entityLabel: "Calendar entry",
      moduleLabel: "Administration",
      viewPermission: "policy.calendar.manage",
      title: (record) => `${record.name} — ${formatDate(record.date)}`,
      reference: (record) => record.date,
      href: (record) => `${routes.adminReferenceData}?tab=calendar&month=${record.date.slice(0, 7)}`,
      searchText: (record) => `${record.type.replaceAll("_", " ")} ${record.note ?? ""}`,
    }),
    defineSource<ModuleSwitch>({
      collection: "moduleSwitches",
      entityLabel: "Module",
      moduleLabel: "Administration",
      viewPermission: "admin.module.view",
      title: (record) => record.name,
      reference: (record) => record.code,
      href: () => routes.adminModules,
      searchText: (record) => `${record.description} ${record.phase}`,
    }),
    defineSource<NotificationDelivery>({
      collection: "notificationDeliveries",
      entityLabel: "Notification delivery",
      moduleLabel: "Administration",
      viewPermission: "notification.delivery.view",
      title: (record) => record.subject,
      reference: (record) => `${CHANNEL_LABELS[record.channel]} · ${record.recipientName}`,
      href: (record) => `${routes.adminNotifications}?delivery=${record.id}`,
      searchText: (record) => `${record.address} ${record.recordReference ?? ""} ${record.eventType} ${record.error ?? ""}`,
    }),
  ],
};
