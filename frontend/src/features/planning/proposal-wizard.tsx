"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Save, Send } from "lucide-react";
import { Button, LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DescriptionList, Money, Stepper } from "@/components/ui/data-display";
import { Alert } from "@/components/ui/feedback";
import { Tabs } from "@/components/ui/tabs";
import { richTextToPlain } from "@/components/ui/rich-text";
import { useToast } from "@/components/ui/toast";
import { PLANNING_FROM_API } from "@/config/env";
import { routes } from "@/config/routes";
import { createProposal } from "@/lib/api/planning-commands";
import { isValidAmount } from "@/lib/decimal";
import { formatMoney } from "@/lib/format";
import { newId, nowIso, runTransition } from "@/mock/actions";
import { DEMO_TODAY } from "@/mock/clock";
import {
  classTotals,
  defaultFundSource,
  draftItemsTotal,
  emptySections,
  EXPENSE_CLASS_LABELS,
  itemsFromDraft,
  nextNumber,
  PRIORITY_META,
  proposalCompleteness,
  QUARTER_LABELS,
  quarterSplit,
  validateDetails,
  validateItems,
  withSectionFlags,
  type CompletenessKey,
  type DetailsDraft,
  type FieldErrors,
  type ItemsDraft,
} from "@/mock/modules/planning/logic";
import type { BudgetCall, Priority, Proposal, Quarter } from "@/mock/modules/planning/types";
import { proposalWorkflow } from "@/mock/modules/planning/workflows";
import { canSeeOffice, OFFICES, officeName } from "@/mock/people";
import { actorOf, useSession } from "@/mock/session";
import {
  blankLine,
  DetailsEditor,
  hgdgDraftOf,
  hgdgErrorsOf,
  hgdgFromDraft,
  HgdgEditor,
  ItemsEditor,
  marketDraftOf,
  marketErrorsOf,
  marketFromDraft,
  MarketEditor,
  torDraftOf,
  torErrorsOf,
  torFromDraft,
  TorEditor,
  wfpDraftOf,
  wfpErrorsOf,
  wfpFromDraft,
  WfpEditor,
  type HgdgDraft,
  type MarketDraft,
  type TorDraft,
  type WfpDraft,
} from "./proposal-editors";
import { CompletenessChecklist } from "./proposal-views";
import { addPlanningRecord, historyItem, readCollection } from "./store-ops";

const STEPS = [
  { id: "details", label: "Project details", description: "Title, objective and class" },
  { id: "items", label: "Items & amounts", description: "Line items and fiscal years" },
  { id: "sections", label: "Planning sections", description: "HGDG, market, TOR, WFP" },
  { id: "review", label: "Review", description: "Check, save or submit" },
];

type SectionTab = "hgdg" | "marketScoping" | "tor" | "wfp";

const SECTION_TABS: Array<{ id: SectionTab; label: string }> = [
  { id: "hgdg", label: "HGDG" },
  { id: "marketScoping", label: "Market scoping" },
  { id: "tor", label: "Terms of Reference" },
  { id: "wfp", label: "Work and Financial Plan" },
];

const PREVIEW_AT = `${DEMO_TODAY}T09:00:00+08:00`;
const SUBMIT_ACTION = proposalWorkflow.actions.find((action) => action.code === "submit");

function stepFor(key: CompletenessKey): { step: number; section?: SectionTab } {
  if (key === "details") return { step: 0 };
  if (key === "amounts") return { step: 1 };

  return { step: 2, section: key };
}

/** Multi-step form for a new proposal under the open Budget Call. */
export function ProposalWizard({ call }: { call: BudgetCall }) {
  const { user } = useSession();
  const router = useRouter();
  const toast = useToast();
  const sections = emptySections();
  const [step, setStep] = useState(0);
  const [sectionTab, setSectionTab] = useState<SectionTab>("hgdg");
  const [details, setDetails] = useState<DetailsDraft>(() => ({
    budgetCallId: call.id,
    title: "",
    objective: "",
    justification: "",
    beneficiaries: "",
    officeId: user?.officeId ?? "",
    category: "",
    expenseClasses: [],
    targetQuarter: "",
    priority: "",
  }));
  const [items, setItems] = useState<ItemsDraft>(() => ({
    structure: "single",
    lineItems: [],
    multiYear: false,
    yearAmounts: [{ fiscalYear: call.fiscalYear, amount: "0.00" }],
    requiresMyca: false,
  }));
  const [hgdg, setHgdg] = useState<HgdgDraft>(() => hgdgDraftOf(sections.hgdg));
  const [market, setMarket] = useState<MarketDraft>(() => marketDraftOf(sections.marketScoping));
  const [tor, setTor] = useState<TorDraft>(() => torDraftOf(sections.tor));
  const [wfp, setWfp] = useState<WfpDraft>(() => wfpDraftOf(sections.wfp));
  const [detailErrors, setDetailErrors] = useState<FieldErrors>({});
  const [itemErrors, setItemErrors] = useState<FieldErrors>({});
  const [showSectionErrors, setShowSectionErrors] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);

  if (!user) {
    return null;
  }

  const sessionUser = user;
  const officeOptions = OFFICES.filter((office) => office.type !== "agency" && office.type !== "committee" && canSeeOffice(sessionUser, office.id)).map((office) => ({ value: office.id, label: office.name }));
  const estimate = draftItemsTotal(items);
  const thisYear = items.multiYear ? items.yearAmounts.find((year) => year.fiscalYear === call.fiscalYear)?.amount ?? "0.00" : estimate;
  const fiscalYearAmount = isValidAmount(thisYear) ? thisYear : "0.00";
  const sectionErrors: Record<SectionTab, FieldErrors> = {
    hgdg: hgdgErrorsOf(hgdg),
    marketScoping: marketErrorsOf(market, DEMO_TODAY),
    tor: torErrorsOf(tor, details.title),
    wfp: wfpErrorsOf(wfp, fiscalYearAmount),
  };

  function buildRecord(id: string, number: string, at: string): Proposal {
    const stamp = { at, by: sessionUser.name };
    const base: Proposal = {
      id,
      status: "draft",
      number,
      budgetCallId: call.id,
      fiscalYear: call.fiscalYear,
      title: details.title.trim(),
      objective: details.objective.trim(),
      justification: details.justification.trim(),
      beneficiaries: details.beneficiaries.trim(),
      officeId: details.officeId,
      proponentId: sessionUser.id,
      proponentName: sessionUser.name,
      category: details.category,
      targetQuarter: (details.targetQuarter || "Q1") as Quarter,
      priority: (details.priority || "medium") as Priority,
      ...itemsFromDraft(items, call.fiscalYear),
      // The classes chosen in the details, even before a line exists for each.
      expenseClasses: details.expenseClasses,
      sections: {
        hgdg: hgdgFromDraft(hgdg, stamp),
        marketScoping: marketFromDraft(market, stamp),
        tor: torFromDraft(tor, stamp, details.title),
        wfp: wfpFromDraft(wfp, stamp),
      },
      documents: [],
      history: [],
      createdAt: at,
      updatedAt: at,
    };

    return { ...base, sections: withSectionFlags(base) };
  }

  const preview = step === 3 ? buildRecord("preview", "New proposal", PREVIEW_AT) : null;
  const completeness = preview ? proposalCompleteness(preview) : [];
  const ready = completeness.length > 0 && completeness.every((item) => item.complete);

  function next() {
    if (step === 0) {
      const errors = validateDetails(details);

      setDetailErrors(errors);

      if (Object.keys(errors).length === 0) {
        // Start each chosen class with one empty line, so the sections are ready to fill.
        if (items.lineItems.length === 0) {
          setItems({ ...items, lineItems: details.expenseClasses.map((expenseClass) => blankLine(expenseClass)) });
        }

        setStep(1);
      }

      return;
    }

    if (step === 1) {
      const errors = validateItems(items, details.expenseClasses);

      setItemErrors(errors);

      if (Object.keys(errors).length > 0) {
        return;
      }

      // Pre-fill the quarterly plan from the target quarter the first time.
      if (wfp.quarters.every((value) => !isValidAmount(value) || Number(value) === 0) && details.targetQuarter) {
        // Operating expenses are spread over the year; anything with Capital Outlay lands in the target quarter.
        const hasCo = details.expenseClasses.includes("CO");
        const spread = hasCo ? details.targetQuarter : "even";

        setWfp({ ...wfp, quarters: quarterSplit(fiscalYearAmount, spread), fundSource: wfp.fundSource || (details.expenseClasses.length > 0 ? defaultFundSource(hasCo ? "CO" : "MOOE") : "") });
      }

      setStep(2);

      return;
    }

    if (step === 2) {
      setShowSectionErrors(true);
      setStep(3);
    }
  }

  function jumpTo(key: CompletenessKey) {
    const target = stepFor(key);

    setStep(target.step);

    if (target.section) {
      setSectionTab(target.section);
    }
  }

  async function save(submit: boolean) {
    if (PLANNING_FROM_API) {
      const draft = buildRecord("new", "", nowIso());
      const outcome = await createProposal({ ...draft, sections: withSectionFlags(draft) }, submit);

      if (!outcome.ok) {
        toast.error("Proposal not saved", outcome.error);
        return;
      }

      const { id, submitted, submitError } = outcome.value;

      if (submitted) {
        toast.success("Proposal submitted", "It was sent to your Division Head for endorsement.");
      } else if (submit) {
        toast.warning("Saved as a draft", submitError ?? "It could not be submitted yet.");
      } else {
        toast.success("Draft saved", "You can finish the remaining parts and submit it later.");
      }

      router.push(routes.proposal(id));

      return;
    }

    const existing = readCollection<Proposal>("proposals");
    const number = nextNumber(`PROP-${call.fiscalYear}-`, existing.map((proposal) => proposal.number));
    const candidate = number.toLowerCase();
    const id = existing.some((proposal) => proposal.id === candidate) ? newId("prop") : candidate;
    const at = nowIso();
    const actor = actorOf(sessionUser);
    const record = { ...buildRecord(id, number, at), history: [historyItem(actor, at, "Created draft proposal", { toStatus: "draft" })] };

    addPlanningRecord("proposals", record, actor, `Created proposal ${number}`);

    if (submit) {
      const result = runTransition(proposalWorkflow, id, "submit", actor);

      if (result.ok) {
        toast.success("Proposal submitted", `${number} was sent to your Division Head for endorsement.`);
      } else {
        toast.warning(`${number} saved as a draft`, result.reasons.join(" "));
      }
    } else {
      toast.success("Draft saved", `${number} is saved. You can finish the remaining parts and submit it later.`);
    }

    router.push(routes.proposal(id));
  }

  return (
    <div className="space-y-6">
      <Card>
        <Stepper steps={STEPS} current={step} />
      </Card>

      {step === 0 ? (
        <Card title="Project details" description={`What the project is and why it is needed. The proposal is filed under ${call.title}.`}>
          <DetailsEditor value={details} onChange={setDetails} errors={detailErrors} officeOptions={officeOptions} officeLocked={officeOptions.length <= 1} />
        </Card>
      ) : null}

      {step === 1 ? (
        <Card title="Items and amounts" description="List what will be procured. The estimate is the sum of the line items.">
          <ItemsEditor value={items} onChange={setItems} errors={itemErrors} fiscalYear={call.fiscalYear} expenseClasses={details.expenseClasses} />
        </Card>
      ) : null}

      {step === 2 ? (
        <Card title="Planning sections" description="All four sections are needed to submit. You can save the draft now and finish them later.">
          <div className="space-y-5">
            <Tabs tabs={SECTION_TABS.map((tab) => ({ ...tab, done: Object.keys(sectionErrors[tab.id]).length === 0 }))} value={sectionTab} onChange={(id) => setSectionTab(id as SectionTab)} />
            {sectionTab === "hgdg" ? <HgdgEditor value={hgdg} onChange={setHgdg} errors={showSectionErrors ? sectionErrors.hgdg : {}} /> : null}
            {sectionTab === "marketScoping" ? (
              <MarketEditor value={market} onChange={setMarket} errors={showSectionErrors ? sectionErrors.marketScoping : {}} estimate={estimate} projectTitle={details.title} officeName={officeName(details.officeId)} representative={user.name} />
            ) : null}
            {sectionTab === "tor" ? <TorEditor value={tor} onChange={setTor} errors={showSectionErrors ? sectionErrors.tor : {}} /> : null}
            {sectionTab === "wfp" ? (
              <WfpEditor
                value={wfp}
                onChange={setWfp}
                errors={showSectionErrors ? sectionErrors.wfp : {}}
                fiscalYear={call.fiscalYear}
                fiscalYearAmount={fiscalYearAmount}
                targetQuarter={details.targetQuarter}
                proponent={officeName(details.officeId)}
                projectTitle={details.title}
                objective={details.objective}
                expenseClasses={details.expenseClasses}
              />
            ) : null}
          </div>
        </Card>
      ) : null}

      {step === 3 && preview ? (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2" title="Review" description="Check the proposal before saving it.">
            <div className="space-y-5">
              <div>
                <p className="text-lg font-semibold text-slate-900">{preview.title}</p>
                <p className="mt-1 text-sm text-slate-600">{richTextToPlain(preview.objective)}</p>
              </div>
              <DescriptionList
                columns={2}
                items={[
                  { label: "Requesting office", value: officeName(preview.officeId) },
                  { label: "Category", value: preview.category },
                  {
                    label: "Expense class",
                    value: preview.expenseClasses.map((expenseClass) => EXPENSE_CLASS_LABELS[expenseClass]).join(" + "),
                    hint: preview.expenseClasses.length > 1 ? `CO ${formatMoney(classTotals(preview.lineItems).CO)} · MOOE ${formatMoney(classTotals(preview.lineItems).MOOE)}` : undefined,
                  },
                  { label: "Target quarter", value: QUARTER_LABELS[preview.targetQuarter] },
                  { label: "Priority", value: PRIORITY_META[preview.priority].label },
                  { label: "Line items", value: `${preview.lineItems.length}` },
                  { label: "Estimated cost", value: <Money value={preview.estimatedAmount} className="font-semibold" /> },
                  { label: `FY ${call.fiscalYear} amount`, value: <Money value={fiscalYearAmount} />, hint: preview.requiresMyca ? "Multi-year · MYCA required" : undefined },
                ]}
              />
              {ready ? (
                <Alert tone="success" title="Ready to submit">
                  Every part is complete. Submit now to send it to your Division Head, or save it as a draft.
                </Alert>
              ) : (
                <Alert tone="info" title="Not ready to submit yet">
                  You can save the draft now. Complete the parts marked in the checklist, then submit from the proposal page before {call.title} closes.
                </Alert>
              )}
            </div>
          </Card>
          <Card title="Submission checklist">
            <CompletenessChecklist items={completeness} onSelect={jumpTo} />
          </Card>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          {step > 0 ? (
            <Button variant="secondary" icon={ArrowLeft} onClick={() => setStep(step - 1)}>
              Back
            </Button>
          ) : (
            <LinkButton href={routes.proposals} variant="secondary">
              Cancel
            </LinkButton>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {step >= 2 ? (
            <Button variant="secondary" icon={Save} onClick={() => void save(false)}>
              Save draft
            </Button>
          ) : null}
          {step < 3 ? (
            <Button iconRight={ArrowRight} onClick={next}>
              {step === 2 ? "Review" : "Next"}
            </Button>
          ) : (
            <Button icon={Send} disabled={!ready} onClick={() => setConfirmSubmit(true)} title={ready ? undefined : "Complete every part first"}>
              Save and submit
            </Button>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={confirmSubmit}
        onClose={() => setConfirmSubmit(false)}
        title="Submit for endorsement?"
        message={SUBMIT_ACTION?.confirmMessage}
        confirmLabel="Save and submit"
        onConfirm={() => save(true)}
      />
    </div>
  );
}
