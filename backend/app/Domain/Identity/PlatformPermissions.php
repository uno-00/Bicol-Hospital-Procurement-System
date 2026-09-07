<?php

declare(strict_types=1);

namespace App\Domain\Identity;

/**
 * Platform permissions seeded in P0 — see docs/10-permission-catalog.md §5.
 */
final class PlatformPermissions
{
    /** @return list<array{code: string, name: string, requires_step_up?: bool, forbidden_for_platform_admin?: bool}> */
    public static function definitions(): array
    {
        return [
            ['code' => 'identity.user.view', 'name' => 'View user accounts'],
            ['code' => 'identity.user.create', 'name' => 'Create a user account'],
            ['code' => 'identity.user.update', 'name' => 'Change user details'],
            ['code' => 'identity.user.disable', 'name' => 'Disable or lock an account'],
            ['code' => 'identity.role.view', 'name' => 'View roles and their permissions'],
            ['code' => 'identity.role.manage', 'name' => 'Create and modify roles'],
            ['code' => 'identity.role.assign', 'name' => 'Assign a role to a user', 'requires_step_up' => true],
            ['code' => 'identity.permission.view', 'name' => 'View the permission catalogue'],
            ['code' => 'identity.office.view', 'name' => 'View the office hierarchy'],
            ['code' => 'identity.office.manage', 'name' => 'Create and modify offices'],
            ['code' => 'identity.scope.assign', 'name' => 'Assign office scope to a user'],
            ['code' => 'identity.session.view', 'name' => 'View active sessions and security events'],
            ['code' => 'identity.supplier_account.view', 'name' => 'View supplier account status'],
            ['code' => 'identity.supplier_account.approve', 'name' => 'Approve a supplier account'],
            ['code' => 'identity.supplier_account.suspend', 'name' => 'Suspend a supplier account'],
            ['code' => 'admin.module.view', 'name' => 'View module enable state'],
            ['code' => 'admin.module.toggle', 'name' => 'Enable or disable a module'],
            ['code' => 'workflow.instance.view', 'name' => 'View workflow state and transition history'],
            ['code' => 'workflow.assignment.view', 'name' => 'View work assignments'],
            ['code' => 'workflow.assignment.reassign', 'name' => 'Reassign a work item'],
            ['code' => 'workflow.gate.view', 'name' => 'View gate results and why something is blocked'],
            ['code' => 'workflow.gate.override', 'name' => 'Override an overridable gate', 'requires_step_up' => true, 'forbidden_for_platform_admin' => true],
            ['code' => 'workflow.definition.view', 'name' => 'View workflow definitions and versions'],
            ['code' => 'policy.policy.view', 'name' => 'View policies and rules'],
            ['code' => 'policy.policy.manage', 'name' => 'Create and edit policy drafts'],
            ['code' => 'policy.version.activate', 'name' => 'Activate a policy version', 'requires_step_up' => true],
            ['code' => 'policy.rule.manage', 'name' => 'Maintain rule parameters'],
            ['code' => 'policy.mode_rule.manage', 'name' => 'Maintain procurement mode conditions'],
            ['code' => 'policy.document_rule.manage', 'name' => 'Maintain document requirement checklists'],
            ['code' => 'policy.approval_rule.manage', 'name' => 'Maintain approval chains'],
            ['code' => 'policy.timeline_rule.manage', 'name' => 'Maintain deadline and SLA rules'],
            ['code' => 'policy.numbering.manage', 'name' => 'Maintain numbering schemes'],
            ['code' => 'policy.calendar.manage', 'name' => 'Maintain working days and holidays'],
            ['code' => 'policy.form_version.manage', 'name' => 'Maintain official form templates and versions'],
            ['code' => 'policy.reference.manage', 'name' => 'Maintain controlled lists'],
            ['code' => 'document.artifact.view', 'name' => 'View document metadata'],
            ['code' => 'document.version.upload', 'name' => 'Upload a document version'],
            ['code' => 'document.version.download', 'name' => 'Download or preview a document'],
            ['code' => 'document.version.approve', 'name' => 'Approve a document version'],
            ['code' => 'document.version.supersede', 'name' => 'Supersede an approved version'],
            ['code' => 'document.access_log.view', 'name' => 'View document access logs'],
            ['code' => 'document.retention.manage', 'name' => 'Maintain retention metadata'],
            ['code' => 'document.quarantine.view', 'name' => 'View quarantined uploads'],
            ['code' => 'document.quarantine.release', 'name' => 'Release a quarantined file after review'],
            ['code' => 'audit.trail.view', 'name' => 'Search and read the audit trail'],
            ['code' => 'audit.trail.export', 'name' => 'Export an audit trail', 'requires_step_up' => true],
            ['code' => 'audit.chain.verify', 'name' => 'Run integrity verification on the audit chain'],
            ['code' => 'notification.own.view', 'name' => 'View own notifications'],
            ['code' => 'notification.delivery.view', 'name' => 'View delivery status and failures'],
            ['code' => 'notification.template.manage', 'name' => 'Maintain notification templates'],
        ];
    }
}
