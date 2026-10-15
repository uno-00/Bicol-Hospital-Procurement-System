<?php

declare(strict_types=1);

namespace App\Domain\Planning;

/**
 * Finds selections that skip a better-ranked project. A project "deviates"
 * when it is selected while some project with a better (lower) rank is
 * not selected. Undecided projects are ignored.
 */
final class SelectionOrderEvaluator
{
    /**
     * @param  array<string, int|null>  $ranks  proposal id => rank
     * @param  array<string, SelectionDecisionType>  $decisions  proposal id => current decision
     *
     * @return list<string> proposal ids of selected projects that deviate from ranking order
     */
    public function deviations(array $ranks, array $decisions): array
    {
        $bestRejectedRank = null;

        foreach ($decisions as $proposalId => $decision) {
            $rank = $ranks[$proposalId] ?? null;

            if ($decision === SelectionDecisionType::NotSelected && $rank !== null) {
                $bestRejectedRank = $bestRejectedRank === null ? $rank : min($bestRejectedRank, $rank);
            }
        }

        if ($bestRejectedRank === null) {
            return [];
        }

        $deviating = [];

        foreach ($decisions as $proposalId => $decision) {
            $rank = $ranks[$proposalId] ?? null;

            if ($decision === SelectionDecisionType::Selected && $rank !== null && $rank > $bestRejectedRank) {
                $deviating[] = (string) $proposalId;
            }
        }

        sort($deviating);

        return $deviating;
    }
}
