import { MockBadge, StatusBadge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { HelpDisclosure } from "@/components/ui/feedback";
import { MYCA_RULE, MYCA_RULE_NOTE, mycaRequired } from "@/mock/modules/bac/rules";
import type { MycaApplicability } from "@/mock/modules/bac/types";

function yesNo(value: boolean): string {
  return value ? "Yes" : "No";
}

/** The conditions of the rule, answered for a request or with the answer that requires a MYCA. */
function RuleQuestions({ answers }: { answers?: MycaApplicability }) {
  return (
    <ul className="divide-y divide-slate-100">
      {MYCA_RULE.questions.map((question) => {
        const answer = answers?.[question.key];

        return (
          <li key={question.key} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 py-2.5 first:pt-0 last:pb-0">
            <span className="min-w-0 flex-1 text-sm text-slate-700">{question.label}</span>
            <span className="shrink-0 text-sm font-medium text-slate-900">{answer === undefined ? `MYCA if ${yesNo(question.requiredAnswer)}` : yesNo(answer)}</span>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * The MYCA applicability rule (G4) as answered for one request. The rule awaits
 * BRHMC confirmation, so it carries the neutral "Pending validation" marker.
 */
export function MycaApplicabilityCard({ answers, className }: { answers: MycaApplicability; className?: string }) {
  const required = mycaRequired(answers);

  return (
    <Card
      title={MYCA_RULE.title}
      actions={<MockBadge />}
      className={className}
      footer={<p className="text-xs text-slate-500">{MYCA_RULE_NOTE}. The MYCA gate applies the rule exactly as shown here.</p>}
    >
      <RuleQuestions answers={answers} />
      <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4">
        <StatusBadge label={required ? "MYCA required" : "MYCA not required"} size="md" />
        <p className="min-w-0 flex-1 text-sm text-slate-600">
          {required
            ? "Every condition of the rule is met, so a recorded MYCA is needed before the procurement may proceed."
            : "At least one condition is not met, so this project does not need a MYCA."}
        </p>
      </div>
    </Card>
  );
}

/** The rule itself, closed by default, for the MYCA register. */
export function MycaApplicabilityHelp({ className }: { className?: string }) {
  return (
    <HelpDisclosure title={MYCA_RULE.title} className={className}>
      <div className="space-y-3">
        <p>{MYCA_RULE.summary}</p>
        <RuleQuestions />
        <p className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <MockBadge />
          {MYCA_RULE_NOTE}. The MYCA gate applies the rule exactly as shown here.
        </p>
      </div>
    </HelpDisclosure>
  );
}
