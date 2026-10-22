"use client";

import { useState } from "react";
import { MessageSquareText, Send } from "lucide-react";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { Field, Input, Textarea } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { askPortalClarification } from "@/lib/api/portal-sync";
import { formatDateTime } from "@/lib/format";
import { CLARIFICATION_CUTOFF_DAYS } from "@/mock/modules/suppliers/rules";
import type { SupplierParticipation, SupplierProfile } from "@/mock/modules/suppliers/types";
import { askClarification } from "./actions";
import { SampleValue } from "./disclosure";
import { PublishedClarificationList } from "./opportunity-parts";
import { clarificationCutoff, isPastDemoNow, type Opportunity } from "./opportunities";
import type { PortalContext } from "./portal";

const QUESTION_MAX = 1000;

type Errors = { section?: string; question?: string };

export interface ClarificationsPanelProps {
  opportunity: Opportunity;
  profile: SupplierProfile;
  participation: SupplierParticipation | undefined;
  portal: PortalContext;
}

/** Published answers for every bidder, the supplier's own questions, and the request form (docs/06 SUP-06). */
export function ClarificationsPanel({ opportunity, profile, participation, portal }: ClarificationsPanelProps) {
  const toast = useToast();
  const [section, setSection] = useState("");
  const [question, setQuestion] = useState("");
  const [errors, setErrors] = useState<Errors>({});

  // With the backend, questions are taken while the opportunity is open; the sample cut-off period is not configured.
  const cutoff = opportunity.negotiated || PROCUREMENT_FROM_API ? opportunity.deadline : clarificationCutoff(opportunity.deadline, CLARIFICATION_CUTOFF_DAYS);
  const intakeOpen = opportunity.stage === "posted" || opportunity.stage === "receiving";
  const closed = !intakeOpen || isPastDemoNow(cutoff);
  const active = participation !== undefined && (participation.status === "joined" || participation.status === "submitted");
  const permitted = portal.can("portal.clarification.ask");
  const canAsk = permitted && active && !closed;
  const mine = [...(participation?.clarifications ?? [])].sort((a, b) => b.askedAt.localeCompare(a.askedAt));

  async function submit() {
    const found: Errors = {};
    const trimmed = question.trim();

    if (section.trim().length < 3) found.section = "Name the section or clause, for example “Section VII, item 3”.";
    if (trimmed.length < 20) found.question = "Write your question in full (at least 20 characters).";
    else if (trimmed.length > QUESTION_MAX) found.question = `Keep the question under ${QUESTION_MAX} characters.`;

    setErrors(found);

    if (Object.keys(found).length > 0 || !participation || !portal.actor) {
      return;
    }

    if (isPastDemoNow(cutoff)) {
      toast.error("Clarification requests are closed", `The last day for requests was ${formatDateTime(cutoff)}.`);
      return;
    }

    if (PROCUREMENT_FROM_API) {
      const outcome = await askPortalClarification(opportunity.activityId, `${section.trim()}: ${trimmed}`);

      if (!outcome.ok) {
        toast.error("The question was not sent", outcome.error);
        return;
      }
    } else {
      askClarification(participation, section, trimmed, portal.actor, profile.name);
    }

    setSection("");
    setQuestion("");
    toast.success("Question sent to the BAC Secretariat", "The answer is published to every prospective bidder, without your company's name.");
  }

  return (
    <div className="space-y-6">
      <Card title="Answered clarifications" description="Published to every prospective bidder. The names of those who asked are never shown.">
        <PublishedClarificationList items={opportunity.detail.publishedClarifications} />
      </Card>

      <Card title="Your questions" padded={false}>
        {mine.length === 0 ? (
          <EmptyState
            icon={MessageSquareText}
            title="You have not asked any questions"
            description={participation ? "Questions you send to the BAC Secretariat appear here with their answers." : "Join the opportunity to ask clarification questions."}
            compact
          />
        ) : (
          <ul className="divide-y divide-slate-100">
            {mine.map((item) => (
              <li key={item.id} className="space-y-1.5 px-5 py-4 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-500">
                    {item.section ? `${item.section} · ` : ""}asked {formatDateTime(item.askedAt)} by {item.askedBy}
                  </span>
                  <StatusBadge label={item.status === "answered" ? "Answered" : "Awaiting answer"} tone={item.status === "answered" ? "success" : "info"} />
                </div>
                <p className="font-medium text-slate-900">{item.question}</p>
                {item.answer ? (
                  <p className="border-l-2 border-slate-200 pl-3 text-slate-700">
                    {item.answer}
                    <span className="mt-1 block text-xs text-slate-500">
                      {item.bulletinRef ? `Answered in ${item.bulletinRef}` : "Answered by the BAC Secretariat"}
                      {item.answeredAt ? ` · ${formatDateTime(item.answeredAt)}` : ""}
                    </span>
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card
        title="Ask a clarification"
        description={
          cutoff ? (
            <span className="inline-flex flex-wrap items-center gap-1.5">
              Requests close {formatDateTime(cutoff)}
              {opportunity.negotiated || PROCUREMENT_FROM_API ? null : <SampleValue>{`${CLARIFICATION_CUTOFF_DAYS} calendar days before the deadline`}</SampleValue>}
            </span>
          ) : undefined
        }
      >
        {canAsk ? (
          <div className="space-y-4">
            <Field label="Section or clause" htmlFor="clar-section" required error={errors.section} hint="Where in the bidding documents your question applies.">
              <Input
                id="clar-section"
                value={section}
                invalid={Boolean(errors.section)}
                placeholder="e.g. Section VII, item 3 — Detectors"
                onChange={(event) => {
                  setSection(event.target.value);
                  setErrors((previous) => ({ ...previous, section: undefined }));
                }}
              />
            </Field>
            <Field label="Question" htmlFor="clar-question" required error={errors.question} hint={`${question.trim().length} / ${QUESTION_MAX} characters`}>
              <Textarea
                id="clar-question"
                rows={4}
                value={question}
                invalid={Boolean(errors.question)}
                onChange={(event) => {
                  setQuestion(event.target.value);
                  setErrors((previous) => ({ ...previous, question: undefined }));
                }}
              />
            </Field>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-slate-500">Answers are published as clarifications or in a bid bulletin for every prospective bidder.</p>
              <Button icon={Send} onClick={() => void submit()}>
                Send question
              </Button>
            </div>
          </div>
        ) : (
          <Alert tone="neutral">
            {!permitted
              ? "Asking clarifications is available to approved suppliers in good standing."
              : !active
                ? participation?.status === "withdrawn"
                  ? "You withdrew from this opportunity."
                  : participation
                    ? "Clarifications are closed for this opportunity."
                    : "Join the opportunity to ask clarification questions."
                : `Clarification requests closed on ${formatDateTime(cutoff)}.`}
          </Alert>
        )}
      </Card>
    </div>
  );
}
