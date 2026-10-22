"use client";

import { useState } from "react";
import { Save } from "lucide-react";
import { MockBadge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, MoneyInput, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { createMycaRequest } from "@/lib/api/procurement-commands";
import { cn } from "@/lib/cn";
import { compareAmounts, isValidAmount, subtractAmounts, sumAmounts } from "@/lib/decimal";
import { formatMoney } from "@/lib/format";
import { newId, nowIso } from "@/mock/actions";
import { DEMO_TODAY } from "@/mock/clock";
import { useCollection } from "@/mock/hooks";
import { MYCA_FUND_SOURCES } from "@/mock/modules/bac/labels";
import { addRecord, updateRecord } from "@/mock/modules/bac/mutations";
import { MYCA_RULE, MYCA_RULE_NOTE, mycaRequired } from "@/mock/modules/bac/rules";
import { fiscalYearsBetween, nextSequence } from "@/mock/modules/bac/selectors";
import type { MycaApplicability, MycaRequest } from "@/mock/modules/bac/types";
import { canSeeOffice, OFFICES } from "@/mock/people";
import { actorOf, useSession } from "@/mock/session";
import { SPINE_BY_KEY } from "@/mock/spine";
import { useActivityDirectory } from "./use-activity-directory";
import { useProposalLookup } from "./use-proposal-lookup";

interface FormErrors {
  title?: string;
  officeId?: string;
  category?: string;
  years?: string;
  totalCost?: string;
  amounts?: string;
  justification?: string;
}

const CURRENT_FISCAL_YEAR = Number(DEMO_TODAY.slice(0, 4));
/** A MYCA covers two to five fiscal years. */
const MAX_YEARS = 5;
const REQUESTING_OFFICE_TYPES = new Set(["office", "service", "department", "section", "unit"]);
const NO_ANSWERS: MycaApplicability = { spansFiscalYears: false, chargedToMultipleYears: false, recurringAnnualService: false };

function clean(value: string): string {
  const text = value.replaceAll(",", "").trim();

  return text.includes(".") ? text : `${text}.00`;
}

function positive(value: string): boolean {
  return isValidAmount(value) && compareAmounts(clean(value), "0") > 0;
}

function Body({ request, onClose, onSaved }: { request?: MycaRequest; onClose: () => void; onSaved: (id: string) => void }) {
  const { user } = useSession();
  const toast = useToast();
  const requests = useCollection<MycaRequest>("mycaRequests");
  const { list: activityList, byId: activities } = useActivityDirectory();
  const lookupProposal = useProposalLookup();
  const offices = user ? OFFICES.filter((office) => REQUESTING_OFFICE_TYPES.has(office.type) && canSeeOffice(user, office.id)) : [];
  const defaultOffice = user && offices.some((office) => office.id === user.officeId) ? user.officeId : (offices[0]?.id ?? "");

  const [title, setTitle] = useState(request?.title ?? "");
  const [officeId, setOfficeId] = useState(request?.officeId ?? defaultOffice);
  const [category, setCategory] = useState(request?.category ?? "");
  const [fundSource, setFundSource] = useState(request?.fundSource ?? MYCA_FUND_SOURCES[0]);
  const [activityId, setActivityId] = useState(request?.activityId ?? "");
  const [proposalRef, setProposalRef] = useState(request?.proposalRef ?? "");
  const [startYear, setStartYear] = useState(request?.startFiscalYear ?? CURRENT_FISCAL_YEAR + 1);
  const [endYear, setEndYear] = useState(request?.endFiscalYear ?? CURRENT_FISCAL_YEAR + 2);
  const [amounts, setAmounts] = useState<Record<number, string>>(() => Object.fromEntries((request?.yearlyAmounts ?? []).map((row) => [row.fiscalYear, row.amount])));
  const [totalCost, setTotalCost] = useState(request?.totalCost ?? "");
  const [justification, setJustification] = useState(request?.justification ?? "");
  const [answers, setAnswers] = useState<MycaApplicability>(request?.applicability ?? NO_ANSWERS);
  const [errors, setErrors] = useState<FormErrors>({});

  const years = fiscalYearsBetween(startYear, endYear);
  const startOptions = Array.from(new Set([...fiscalYearsBetween(CURRENT_FISCAL_YEAR, CURRENT_FISCAL_YEAR + 4), startYear])).sort((a, b) => a - b);
  const endOptions = fiscalYearsBetween(startYear + 1, startYear + MAX_YEARS - 1);
  const yearSum = sumAmounts(years.map((year) => (isValidAmount(amounts[year] ?? "") ? clean(amounts[year]) : "0")));
  const totalValid = positive(totalCost);
  const balance = totalValid ? compareAmounts(yearSum, clean(totalCost)) : 0;
  const required = mycaRequired(answers);
  const activityOptions = activityList.filter((item) => user && canSeeOffice(user, item.officeId) && item.stage !== "closed" && item.stage !== "cancelled");

  function changeStart(value: number) {
    setStartYear(value);
    setEndYear((current) => Math.min(Math.max(current, value + 1), value + MAX_YEARS - 1));
  }

  function changeActivity(value: string) {
    setActivityId(value);

    const info = activities.get(value);
    const project = info?.projectKey ? SPINE_BY_KEY.get(info.projectKey) : undefined;

    if (project && proposalRef.trim() === "") {
      setProposalRef(project.proposalNo);
    }

    if (info && title.trim() === "") {
      setTitle(info.title);
    }

    if (info && totalCost.trim() === "") {
      setTotalCost(info.abc);
    }
  }

  async function save() {
    if (!user) {
      return;
    }

    const next: FormErrors = {};

    if (title.trim().length < 10) next.title = "Enter the title of the project or contract.";
    if (!officeId) next.officeId = "Choose the proponent office.";
    if (category.trim().length < 3) next.category = "Enter the category, e.g. Imaging Equipment.";
    if (endYear <= startYear) next.years = "A MYCA covers two or more fiscal years.";
    if (!totalValid) next.totalCost = "Enter the total contract cost, e.g. 12400000.00.";
    if (years.some((year) => !positive(amounts[year] ?? ""))) next.amounts = "Enter the amount charged to every fiscal year covered.";
    else if (totalValid && balance !== 0) next.amounts = `The yearly amounts add up to ${formatMoney(yearSum)}, not the total contract cost of ${formatMoney(clean(totalCost))}.`;
    if (justification.trim().length < 40) next.justification = "Explain in a few sentences why the contract must run over several fiscal years.";

    setErrors(next);

    if (Object.keys(next).length > 0) {
      return;
    }

    const activity = activities.get(activityId);
    const reference = proposalRef.trim();
    const proposal = reference ? lookupProposal({ proposalRef: reference }) : undefined;
    const fields = {
      title: title.trim(),
      officeId,
      category: category.trim(),
      fundSource,
      activityId: activity?.id,
      projectKey: activity?.projectKey,
      proposalRef: reference || undefined,
      proposalId: proposal?.id,
      startFiscalYear: startYear,
      endFiscalYear: endYear,
      totalCost: clean(totalCost),
      yearlyAmounts: years.map((year) => ({ fiscalYear: year, amount: clean(amounts[year]) })),
      justification: justification.trim(),
      applicability: answers,
    };

    if (PROCUREMENT_FROM_API) {
      // The backend records the request against the multi-year project proposal; a revision is a new request.
      if (request) {
        setErrors({ title: "A recorded MYCA request is not revised; return it and submit a new request if the details change." });
        return;
      }

      if (!proposal?.id) {
        setErrors({ title: "Link the project proposal flagged as multi-year (its reference number)." });
        return;
      }

      const created = await createMycaRequest({
        proposalId: proposal.id,
        title: title.trim(),
        yearAmounts: Object.fromEntries(years.map((year) => [String(year), clean(amounts[year])])),
        justification: justification.trim(),
      });

      if (!created.ok) {
        setErrors({ title: created.error });
        return;
      }

      toast.success("MYCA request saved as a draft", "Submit it for endorsement when ready.");
      onSaved(created.value);
      return;
    }

    if (request) {
      updateRecord<MycaRequest>("mycaRequests", request.id, fields, actorOf(user), `Revised ${request.number}`, { historyAction: "Request details revised", auditAction: "myca.request.update" });
      toast.success("MYCA request updated", `${request.number} was saved.`);
      onSaved(request.id);

      return;
    }

    const at = nowIso();
    const number = nextSequence(
      requests.map((item) => item.number),
      `MYCA-${CURRENT_FISCAL_YEAR}-`,
    );
    const candidate = number.toLowerCase();
    const id = requests.some((item) => item.id === candidate) ? newId("myca") : candidate;
    const record: MycaRequest = {
      id,
      number,
      status: "draft",
      ...fields,
      requestedById: user.id,
      requestedByName: user.name,
      documents: [],
      history: [{ id: newId("his"), at, actorId: user.id, actorName: user.name, actorRole: user.primaryRole.name, action: "Request created", actionCode: "create", toStatus: "draft" }],
      createdAt: at,
      updatedAt: at,
    };

    addRecord("mycaRequests", record, actorOf(user), `Created MYCA request ${number}`);
    toast.success("MYCA request saved as a draft", `${number} — attach the cost estimate and implementation schedule, then submit it for endorsement.`);
    onSaved(id);
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="xl"
      title={request ? `Edit ${request.number}` : "New MYCA request"}
      description="Multi-Year Contract Authority for a contract implemented and paid over more than one fiscal year. The division head endorses the request; DBM issues the authority outside BPMS."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button icon={Save} onClick={() => void save()}>
            {request ? "Save changes" : "Save draft"}
          </Button>
        </>
      }
    >
      <div className="space-y-6">
        <section className="space-y-4">
          <h3 className="text-sm font-semibold text-slate-900">Project</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Procurement activity" htmlFor="myca-activity" hint="Leave empty while the project is still in planning.">
              <Select
                id="myca-activity"
                value={activityId}
                placeholder="Not yet in procurement"
                options={activityOptions.map((item) => ({ value: item.id, label: `${item.ref} — ${item.title}` }))}
                onChange={(event) => changeActivity(event.target.value)}
              />
            </Field>
            <Field label="Project proposal" htmlFor="myca-proposal" hint="Reference of the approved proposal, e.g. PROP-2028-0014.">
              <Input id="myca-proposal" value={proposalRef} placeholder="PROP-YYYY-NNNN" onChange={(event) => setProposalRef(event.target.value.toUpperCase())} />
            </Field>
            <Field label="Title" htmlFor="myca-title" required error={errors.title} className="sm:col-span-2">
              <Input id="myca-title" value={title} invalid={Boolean(errors.title)} placeholder="e.g. CT Scanner Replacement (128-Slice) with Shielding Retrofit" onChange={(event) => setTitle(event.target.value)} />
            </Field>
            <Field label="Proponent office" htmlFor="myca-office" required error={errors.officeId}>
              <Select
                id="myca-office"
                value={officeId}
                placeholder={offices.length === 0 ? "No office in your scope" : undefined}
                invalid={Boolean(errors.officeId)}
                disabled={offices.length <= 1}
                options={offices.map((office) => ({ value: office.id, label: office.name }))}
                onChange={(event) => setOfficeId(event.target.value)}
              />
            </Field>
            <Field label="Category" htmlFor="myca-category" required error={errors.category}>
              <Input id="myca-category" value={category} invalid={Boolean(errors.category)} placeholder="e.g. Imaging Equipment" onChange={(event) => setCategory(event.target.value)} />
            </Field>
            <Field label="Fund source" htmlFor="myca-fund" required className="sm:col-span-2">
              <Select id="myca-fund" value={fundSource} options={MYCA_FUND_SOURCES.map((value) => ({ value, label: value }))} onChange={(event) => setFundSource(event.target.value)} />
            </Field>
          </div>
        </section>

        <section className="space-y-4">
          <h3 className="text-sm font-semibold text-slate-900">Cost per fiscal year</h3>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="First fiscal year" htmlFor="myca-start" required error={errors.years}>
              <Select id="myca-start" value={String(startYear)} options={startOptions.map((year) => ({ value: String(year), label: `FY ${year}` }))} onChange={(event) => changeStart(Number(event.target.value))} />
            </Field>
            <Field label="Last fiscal year" htmlFor="myca-end" required>
              <Select id="myca-end" value={String(endYear)} options={endOptions.map((year) => ({ value: String(year), label: `FY ${year}` }))} onChange={(event) => setEndYear(Number(event.target.value))} />
            </Field>
            <Field label="Total contract cost" htmlFor="myca-total" required error={errors.totalCost}>
              <MoneyInput id="myca-total" value={totalCost} invalid={Boolean(errors.totalCost)} placeholder="0.00" onChange={setTotalCost} />
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {years.map((year) => (
              <Field key={year} label={`Charged to FY ${year}`} htmlFor={`myca-fy-${year}`}>
                <MoneyInput
                  id={`myca-fy-${year}`}
                  value={amounts[year] ?? ""}
                  placeholder="0.00"
                  invalid={Boolean(errors.amounts) && !positive(amounts[year] ?? "")}
                  onChange={(value) => setAmounts((current) => ({ ...current, [year]: value }))}
                />
              </Field>
            ))}
          </div>
          <p className="text-xs text-slate-500">
            Yearly amounts <span className="font-semibold tabular-nums text-slate-800">{formatMoney(yearSum)}</span>
            {totalValid ? (
              <>
                {" "}
                · total contract cost <span className="tabular-nums">{formatMoney(clean(totalCost))}</span> ·{" "}
                <span className={cn("font-medium", balance === 0 ? "text-brand-700" : balance < 0 ? "text-amber-700" : "text-red-700")}>
                  {balance === 0
                    ? "matches the total"
                    : balance < 0
                      ? `${formatMoney(subtractAmounts(clean(totalCost), yearSum))} still to allocate`
                      : `${formatMoney(subtractAmounts(yearSum, clean(totalCost)))} over the total`}
                </span>
              </>
            ) : null}
          </p>
          {errors.amounts ? (
            <p className="text-xs font-medium text-red-600" role="alert">
              {errors.amounts}
            </p>
          ) : null}
        </section>

        <section className="space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">Justification</h3>
          <Field
            label="Why must the contract run over several fiscal years?"
            htmlFor="myca-justification"
            required
            error={errors.justification}
            hint="Describe the phasing of delivery, installation or services, and how the payments follow it."
          >
            <Textarea id="myca-justification" rows={4} value={justification} invalid={Boolean(errors.justification)} onChange={(event) => setJustification(event.target.value)} />
          </Field>
        </section>

        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900">Applicability</h3>
            <MockBadge />
          </div>
          <p className="text-sm text-slate-600">{MYCA_RULE.summary}</p>
          <div className="space-y-3 rounded-lg border border-slate-200 p-4">
            {MYCA_RULE.questions.map((question) => (
              <Checkbox
                key={question.key}
                checked={answers[question.key]}
                onChange={(event) => setAnswers((current) => ({ ...current, [question.key]: event.target.checked }))}
                label={question.label}
                description={`Tick if this applies. A MYCA is needed only if the answer is “${question.requiredAnswer ? "Yes" : "No"}”.`}
              />
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <StatusBadge label={required ? "MYCA required" : "MYCA not required"} />
            <span className="text-slate-600">
              {required
                ? "The request can be submitted for endorsement once its supporting documents are attached."
                : "Under this rule the project does not need a MYCA. The draft can be saved but not submitted."}
            </span>
          </div>
          <p className="text-xs italic text-slate-500">{MYCA_RULE_NOTE}</p>
        </section>
      </div>
    </Modal>
  );
}

/** Files a new MYCA request or edits a draft / returned one (myca.request.create). */
export function MycaFormModal({ open, request, onClose, onSaved }: { open: boolean; request?: MycaRequest; onClose: () => void; onSaved: (id: string) => void }) {
  return open ? <Body request={request} onClose={onClose} onSaved={onSaved} /> : null;
}
