import { Scale } from "lucide-react";
import { Badge, MockBadge, StatusBadge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { MYCA_RULE, MYCA_RULE_NOTE, mycaRequired } from "@/mock/modules/bac/rules";
import type { MycaApplicability } from "@/mock/modules/bac/types";

function yesNo(value: boolean): string {
  return value ? "Yes" : "No";
}

/**
 * The MYCA applicability rule (G4). With answers it shows how a request meets
 * each condition; without answers it explains the rule. The rule awaits BRHMC
 * confirmation, so it carries the neutral "Pending validation" status.
 */
export function MycaApplicabilityCard({ answers, className }: { answers?: MycaApplicability; className?: string }) {
  const required = answers ? mycaRequired(answers) : undefined;

  return (
    <Card
      title={MYCA_RULE.title}
      description={MYCA_RULE.summary}
      icon={Scale}
      actions={<MockBadge />}
      className={className}
      footer={<p className="text-xs text-slate-500">{MYCA_RULE_NOTE}. The MYCA gate applies the rule exactly as shown here.</p>}
    >
      <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
        {MYCA_RULE.questions.map((question) => {
          const answer = answers?.[question.key];

          return (
            <li key={question.key} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1.5 px-3 py-2.5">
              <span className="min-w-0 flex-1 text-sm text-slate-700">{question.label}</span>
              {answer === undefined ? (
                <Badge tone="neutral">MYCA if {yesNo(question.requiredAnswer)}</Badge>
              ) : (
                <Badge tone={answer === question.requiredAnswer ? "success" : "warning"}>{yesNo(answer)}</Badge>
              )}
            </li>
          );
        })}
      </ul>
      {required !== undefined ? (
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-lg bg-slate-50 px-3 py-2.5">
          <StatusBadge label={required ? "MYCA required" : "MYCA not required"} tone={required ? "brand" : "neutral"} size="md" />
          <p className="min-w-0 flex-1 text-sm text-slate-600">
            {required
              ? "Every condition of the rule is met, so a recorded MYCA is needed before the procurement may proceed."
              : "At least one condition is not met, so this project does not need a MYCA."}
          </p>
        </div>
      ) : null}
    </Card>
  );
}
