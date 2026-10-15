<?php

declare(strict_types=1);

namespace Tests\Unit\Planning;

use App\Domain\Planning\RankingMethodRules;
use App\Domain\Planning\RankingOrderValidator;
use App\Domain\Planning\SelectionDecisionType;
use App\Domain\Planning\SelectionOrderEvaluator;
use PHPUnit\Framework\Attributes\Test;
use PHPUnit\Framework\TestCase;

final class RankingRulesTest extends TestCase
{
    #[Test]
    public function unconfigured_rules_fall_back_to_the_strictest_reading(): void
    {
        $rules = RankingMethodRules::fromRules([]);

        $this->assertFalse($rules->tiesAllowed);
        $this->assertFalse($rules->scoreRequired);
        $this->assertFalse($rules->hopeMayDeviateFromOrder);
    }

    #[Test]
    public function only_a_literal_true_enables_a_rule(): void
    {
        $rules = RankingMethodRules::fromRules(['ties_allowed' => 'yes', 'score_required' => 1]);

        $this->assertFalse($rules->tiesAllowed);
        $this->assertFalse($rules->scoreRequired);
    }

    #[Test]
    public function validator_flags_out_of_range_ranks_and_missing_scores(): void
    {
        $errors = (new RankingOrderValidator)->validateForCompletion([
            ['proposal_id' => 'A', 'rank' => 1, 'score' => null],
            ['proposal_id' => 'B', 'rank' => 5, 'score' => '80'],
        ], new RankingMethodRules(tiesAllowed: false, scoreRequired: true, hopeMayDeviateFromOrder: false));

        $this->assertCount(2, $errors['entries']);
    }

    #[Test]
    public function validator_accepts_a_complete_unique_order(): void
    {
        $errors = (new RankingOrderValidator)->validateForCompletion([
            ['proposal_id' => 'A', 'rank' => 2, 'score' => null],
            ['proposal_id' => 'B', 'rank' => 1, 'score' => null],
        ], RankingMethodRules::fromRules([]));

        $this->assertSame([], $errors);
    }

    #[Test]
    public function evaluator_finds_selections_that_skip_a_better_ranked_project(): void
    {
        $deviations = (new SelectionOrderEvaluator)->deviations(
            ['A' => 1, 'B' => 2, 'C' => 3],
            [
                'A' => SelectionDecisionType::Selected,
                'B' => SelectionDecisionType::NotSelected,
                'C' => SelectionDecisionType::Selected,
            ],
        );

        $this->assertSame(['C'], $deviations);
    }

    #[Test]
    public function selecting_in_rank_order_is_not_a_deviation(): void
    {
        $deviations = (new SelectionOrderEvaluator)->deviations(
            ['A' => 1, 'B' => 2, 'C' => 3],
            [
                'A' => SelectionDecisionType::Selected,
                'B' => SelectionDecisionType::Selected,
                'C' => SelectionDecisionType::NotSelected,
            ],
        );

        $this->assertSame([], $deviations);
    }
}
