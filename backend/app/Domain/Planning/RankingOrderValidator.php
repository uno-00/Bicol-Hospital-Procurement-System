<?php

declare(strict_types=1);

namespace App\Domain\Planning;

/**
 * Structural checks on a ranking before it can be completed. These do not
 * decide the ranking; they only refuse an order that is incomplete or that
 * breaks a configured rule.
 */
final class RankingOrderValidator
{
    /**
     * @param  list<array{proposal_id: string, rank: ?int, score: ?string}>  $entries
     *
     * @return array<string, list<string>> field errors, empty when valid
     */
    public function validateForCompletion(array $entries, RankingMethodRules $rules): array
    {
        $errors = [];
        $count = count($entries);

        if ($count === 0) {
            return ['entries' => ['The ranking round has no projects.']];
        }

        $seen = [];

        foreach ($entries as $entry) {
            $rank = $entry['rank'];

            if ($rank === null) {
                $errors['entries'][] = "Project {$entry['proposal_id']} has no rank.";

                continue;
            }

            if ($rank < 1 || $rank > $count) {
                $errors['entries'][] = "Project {$entry['proposal_id']} has rank {$rank}; ranks must be between 1 and {$count}.";
            }

            if ($rules->scoreRequired && $entry['score'] === null) {
                $errors['entries'][] = "Project {$entry['proposal_id']} needs a score under the configured ranking method.";
            }

            $seen[$rank][] = $entry['proposal_id'];
        }

        if (! $rules->tiesAllowed) {
            foreach ($seen as $rank => $proposalIds) {
                if (count($proposalIds) > 1) {
                    $errors['entries'][] = "Rank {$rank} is shared by more than one project; the configured ranking method does not allow ties.";
                }
            }
        }

        return $errors;
    }
}
