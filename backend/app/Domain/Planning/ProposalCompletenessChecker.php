<?php

declare(strict_types=1);

namespace App\Domain\Planning;

use App\Domain\Document\DocumentVersionStatus;
use App\Models\ProjectProposal;

final class ProposalCompletenessChecker
{
    /** @return list<string> */
    public function missingItems(ProjectProposal $proposal): array
    {
        $proposal->loadMissing(['items', 'yearAmounts', 'planningSections.documentArtifact.latestVersion']);

        $missing = [];

        if ($proposal->objective === null || trim($proposal->objective) === '') {
            $missing[] = 'Proposal objective is required.';
        }

        if ($proposal->target_implementation_year === null) {
            $missing[] = 'Target implementation year is required.';
        }

        if ($proposal->yearAmounts->isEmpty()) {
            $missing[] = 'At least one fiscal-year amount breakdown is required.';
        }

        if ($proposal->structure_type === ProposalStructureType::MultiItem->value && $proposal->items->isEmpty()) {
            $missing[] = 'Multi-item proposals must include line items.';
        }

        foreach (PlanningSectionType::cases() as $sectionType) {
            if (! $sectionType->isRequiredForSubmission()) {
                continue;
            }

            $section = $proposal->planningSections->firstWhere('section_type', $sectionType->value);

            if ($section === null || ! $this->sectionIsComplete($section)) {
                $missing[] = sprintf(
                    'Planning section "%s" requires structured content or an uploaded document.',
                    str_replace('_', ' ', $sectionType->value),
                );
            }
        }

        return $missing;
    }

    public function isComplete(ProjectProposal $proposal): bool
    {
        return $this->missingItems($proposal) === [];
    }

    private function sectionIsComplete(\App\Models\ProposalPlanningSection $section): bool
    {
        if ($this->contentIsPresent($section->content)) {
            return true;
        }

        $artifact = $section->documentArtifact;

        if ($artifact === null) {
            return false;
        }

        $latest = $artifact->latestVersion;

        return $latest !== null && in_array($latest->status, [
            DocumentVersionStatus::Approved,
            DocumentVersionStatus::PendingApproval,
        ], true);
    }

    /** @param  array<string, mixed>|null  $content */
    private function contentIsPresent(?array $content): bool
    {
        if ($content === null || $content === []) {
            return false;
        }

        // Sections saved by the proposal screens carry their own completeness
        // flag; respect it rather than treating any content as complete.
        if (array_key_exists('complete', $content)) {
            return $content['complete'] === true;
        }

        foreach ($content as $value) {
            if ($value === null) {
                continue;
            }

            if (is_string($value) && trim($value) !== '') {
                return true;
            }

            if (is_array($value) && $value !== []) {
                return true;
            }

            if (! is_string($value) && ! is_array($value)) {
                return true;
            }
        }

        return false;
    }
}
