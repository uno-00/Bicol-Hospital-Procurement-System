"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Eye, EyeOff, Lock, Paperclip, Pencil, Send, ShieldCheck } from "lucide-react";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button, LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { RefCode, Stepper } from "@/components/ui/data-display";
import { Alert } from "@/components/ui/feedback";
import { Checkbox, Field, FileChip, Input, MoneyInput, type PickedFile } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { routes } from "@/config/routes";
import { compareAmounts, isValidAmount, toCentavos } from "@/lib/decimal";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import { submitPortalBid, type PortalBidReceipt } from "@/lib/api/portal-sync";
import { checklistFor } from "@/mock/modules/suppliers/rules";
import { pesosInWords } from "./amount-words";
import type { BidWizardProps } from "./bid-wizard";
import { DOCUMENT_STATE_META } from "./labels";
import { intakeMessage } from "./opportunities";
import { SubmissionReceipt } from "./receipt";

/**
 * Sealed bid submission against the backend. The bidding documents state what
 * to attach and which bid security is acceptable; neither list is configured
 * in BPMS yet, so the supplier attaches the files and names the security form.
 * The amount, security and files go to the backend's sealed custody in one
 * request and only the receipt comes back.
 */

const STEPS = [
  { id: "documents", label: "Bid documents" },
  { id: "financial", label: "Bid price" },
  { id: "security", label: "Bid security" },
  { id: "review", label: "Review & submit" },
];

const ACCEPTED = ".pdf,.docx,.xlsx,.jpg,.png";

/** The backend accepts up to 20 files per bid (SupplierPortalController::submitBid). */
const MAX_FILES = 20;

type Errors = Record<string, string>;

const clean = (value: string) => value.trim().replaceAll(",", "");

function SummaryRow({ label, value, onEdit }: { label: string; value: React.ReactNode; onEdit?: () => void }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 py-3">
      <div className="min-w-0">
        <p className="text-[13px] text-slate-500">{label}</p>
        <div className="mt-1 text-sm text-slate-900">{value}</div>
      </div>
      {onEdit ? (
        <Button size="xs" variant="ghost" icon={Pencil} onClick={onEdit}>
          Edit
        </Button>
      ) : null}
    </div>
  );
}

export function ConnectedBidWizard({ opportunity, profile, participation, existingSubmission, portal }: BidWizardProps) {
  const toast = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState(0);
  const [files, setFiles] = useState<PickedFile[]>([]);
  const [amount, setAmount] = useState("");
  const [amountConfirm, setAmountConfirm] = useState("");
  const [showAmount, setShowAmount] = useState(false);
  const [securityForm, setSecurityForm] = useState("");
  const [securityAmount, setSecurityAmount] = useState("");
  const [declarations, setDeclarations] = useState<Record<string, boolean>>({});
  const [errors, setErrors] = useState<Errors>({});
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState<PortalBidReceipt | null>(null);

  const registryDocuments = useMemo(() => checklistFor(profile).filter((item) => item.current), [profile]);
  const problems = (profile as { biddingProblems?: string[] }).biddingProblems ?? [];
  const declarationItems = [
    ...opportunity.detail.bulletins.map((bulletin) => ({ id: `bulletin-${bulletin.id}`, label: `I have read ${bulletin.number}`, description: `Issued ${formatDate(bulletin.issuedAt)} — ${bulletin.title}.` })),
    { id: "sealed", label: "I understand the bid will be sealed", description: `It cannot be read by anyone until the authorised opening, and cannot be changed after the deadline of ${formatDateTime(opportunity.deadline)}.` },
    { id: "authority", label: `I am authorised to submit this bid for ${profile.name}`, description: "The files attached are the ones the company submits for this procurement." },
  ];

  function validateStep(id: string): Errors {
    const found: Errors = {};

    if (id === "documents" && files.length === 0) {
      found.files = "Attach the documents the bidding documents ask for.";
    }

    if (id === "financial") {
      const value = clean(amount);

      if (!isValidAmount(value) || toCentavos(value) <= BigInt(0)) {
        found.amount = "Enter your total bid price in pesos, for example 11,980,000.00.";
      } else if (compareAmounts(value, clean(amountConfirm) || "0") !== 0) {
        found.amountConfirm = "The two amounts do not match. Re-enter the same total bid price.";
      }
    }

    if (id === "security" && securityAmount.trim() !== "" && !isValidAmount(clean(securityAmount))) {
      found.securityAmount = "Enter the amount in pesos, or leave it blank.";
    }

    if (id === "review") {
      for (const item of declarationItems) {
        if (!declarations[item.id]) found[`declaration-${item.id}`] = "Confirm this to submit.";
      }
    }

    return found;
  }

  function goNext() {
    const found = validateStep(STEPS[step].id);
    setErrors(found);

    if (Object.values(found).some(Boolean)) {
      toast.warning("Some items need your attention", "Check the highlighted fields on this step.");
      return;
    }

    if (step < STEPS.length - 1) {
      setStep(step + 1);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      setConfirmOpen(true);
    }
  }

  async function finalize(): Promise<string | void> {
    setSubmitting(true);
    const outcome = await submitPortalBid(opportunity.activityId, {
      amount: clean(amount),
      securityForm: securityForm.trim() || null,
      securityAmount: securityAmount.trim() ? clean(securityAmount) : null,
      files: files.map((file) => file.file).filter((file): file is File => file !== undefined),
    });
    setSubmitting(false);

    if (!outcome.ok) {
      return outcome.error;
    }

    // The amount is not kept in the page once the package is sealed.
    setAmount("");
    setAmountConfirm("");
    setReceipt(outcome.value);
    toast.success("Sealed bid submitted", `Receipt ${outcome.value.receipt_number} — keep it for your records.`);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  if (receipt) {
    return (
      <div className="space-y-6">
        <Alert tone="success" icon={ShieldCheck} title="Your sealed bid was received">
          Keep the receipt number and hash. You may withdraw the bid before the deadline from the opportunity page; after {formatDateTime(opportunity.deadline)} it cannot be changed.
        </Alert>
        <SubmissionReceipt
          receipt={{
            receiptNo: receipt.receipt_number,
            receiptHash: receipt.package_hash,
            submittedAt: receipt.submitted_at,
            activityRef: opportunity.reference,
            activityTitle: opportunity.title,
            supplierName: profile.name,
            supplierTin: profile.tin,
            submittedBy: portal.account?.name,
            documentsCount: receipt.documents_count,
            // Sealed with the bid, like the price; the receipt does not repeat it (the saved receipts leave it out too).
            bidSecurity: undefined,
            openingAt: opportunity.openingAt,
          }}
        />
        <div className="flex flex-wrap gap-2">
          <LinkButton href={routes.portalSubmissions} variant="secondary">
            My bids and receipts
          </LinkButton>
          <LinkButton href={routes.portalOpportunity(opportunity.activityId)} variant="ghost" icon={ArrowLeft}>
            Back to the opportunity
          </LinkButton>
        </div>
      </div>
    );
  }

  if (existingSubmission) {
    return (
      <Card title="You already have a sealed bid for this opportunity">
        <p className="text-sm text-slate-600">
          Receipt <RefCode className="font-medium text-slate-900">{existingSubmission.receiptNo}</RefCode> was issued on {formatDateTime(existingSubmission.submittedAt)}. To change your bid before the deadline,
          withdraw it from the opportunity page and submit a new one.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <LinkButton href={routes.portalSubmissions}>View receipt</LinkButton>
          <LinkButton href={routes.portalOpportunity(opportunity.activityId)} variant="secondary">
            Back to the opportunity
          </LinkButton>
        </div>
      </Card>
    );
  }

  const blocker =
    (problems.length > 0 ? problems.join(" ") : null) ??
    (!portal.can("portal.bid.submit") ? "Your account cannot submit bids at the moment. Contact the BAC Secretariat." : null) ??
    (opportunity.deadlinePassed ? `The deadline for bids passed on ${formatDateTime(opportunity.deadline)}. Late bids are not accepted.` : null) ??
    (!opportunity.acceptingBids ? intakeMessage(opportunity) : null) ??
    (!participation ? "Join this opportunity from the opportunity page before submitting a bid." : null);

  if (blocker) {
    return (
      <Card title="You cannot submit a bid right now">
        <Alert tone="warning">{blocker}</Alert>
        <div className="mt-4">
          <LinkButton href={routes.portalOpportunity(opportunity.activityId)} variant="secondary" icon={ArrowLeft}>
            Back to the opportunity
          </LinkButton>
        </div>
      </Card>
    );
  }

  const value = clean(amount);
  const stepId = STEPS[step].id;
  const aboveAbc = isValidAmount(value) && compareAmounts(value, opportunity.abc) > 0;

  return (
    <div className="space-y-6">
      <Card>
        <Stepper steps={STEPS} current={step} />
      </Card>

      {stepId === "documents" ? (
        <>
          <Card title="Registration documents on file" description="Your current registration documents, as validated by the BAC Secretariat.">
            <ul className="grid gap-x-8 sm:grid-cols-2">
              {registryDocuments.map((item) => (
                <li key={item.requirement.code} className="flex items-center justify-between gap-2 border-b border-slate-100 py-2 text-sm">
                  <span className="min-w-0 truncate text-slate-800">{item.requirement.shortLabel}</span>
                  <StatusBadge label={DOCUMENT_STATE_META[item.state].label} tone={DOCUMENT_STATE_META[item.state].tone} />
                </li>
              ))}
            </ul>
          </Card>
          <Card title="Documents for this bid" description="Attach the eligibility, technical and financial documents the bidding documents ask for. Each file is sealed with the bid.">
            {files.length > 0 ? (
              <ul className="space-y-2">
                {files.map((file, index) => (
                  <li key={`${file.name}-${index}`}>
                    <FileChip file={file} onRemove={() => setFiles((previous) => previous.filter((_, position) => position !== index))} />
                  </li>
                ))}
              </ul>
            ) : null}
            {errors.files ? (
              <p className="mt-2 text-xs font-medium text-red-600" role="alert">
                {errors.files}
              </p>
            ) : null}
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <Button size="sm" variant="secondary" icon={Paperclip} disabled={files.length >= MAX_FILES} onClick={() => inputRef.current?.click()}>
                Attach files
              </Button>
              <span className="text-xs text-slate-500">
                {files.length} of up to {MAX_FILES} files
              </span>
            </div>
            <input
              ref={inputRef}
              type="file"
              multiple
              accept={ACCEPTED}
              className="sr-only"
              aria-label="Attach bid documents"
              onChange={(event) => {
                const picked = Array.from(event.target.files ?? []).map((file) => ({
                  name: file.name,
                  sizeKb: Math.max(1, Math.round(file.size / 1024)),
                  fileType: (["docx", "xlsx", "jpg", "png"].find((type) => file.name.toLowerCase().endsWith(`.${type}`)) ?? "pdf") as PickedFile["fileType"],
                  file,
                }));
                setFiles((previous) => [...previous, ...picked].slice(0, MAX_FILES));
                setErrors((previous) => ({ ...previous, files: "" }));
                event.target.value = "";
              }}
            />
          </Card>
        </>
      ) : null}

      {stepId === "financial" ? (
        <Card title="Bid price">
          <div className="space-y-5">
            <Alert tone="info" icon={Lock} title="Sealed on submission">
              The price is sealed with your files. Until the authorised opening, BRHMC sees only the time of submission, the receipt number and the hash.
            </Alert>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Total bid price" htmlFor="bid-amount" required error={errors.amount} hint={`ABC: ${formatMoney(opportunity.abc)}`}>
                <MoneyInput
                  id="bid-amount"
                  value={amount}
                  invalid={Boolean(errors.amount)}
                  autoComplete="off"
                  placeholder="0.00"
                  onChange={(next) => {
                    setAmount(next);
                    setErrors((previous) => ({ ...previous, amount: "" }));
                  }}
                />
              </Field>
              <Field label="Re-enter the total bid price" htmlFor="bid-amount-confirm" required error={errors.amountConfirm} hint="Prevents typing mistakes.">
                <MoneyInput
                  id="bid-amount-confirm"
                  value={amountConfirm}
                  invalid={Boolean(errors.amountConfirm)}
                  autoComplete="off"
                  placeholder="0.00"
                  onPaste={(event) => event.preventDefault()}
                  onChange={(next) => {
                    setAmountConfirm(next);
                    setErrors((previous) => ({ ...previous, amountConfirm: "" }));
                  }}
                />
              </Field>
            </div>
            {aboveAbc ? <Alert tone="warning">This amount is above the ABC of {formatMoney(opportunity.abc)}.</Alert> : null}
            {isValidAmount(value) && toCentavos(value) > BigInt(0) ? (
              <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">
                <span className="text-[13px] text-slate-500">In words</span>
                <span className="mt-0.5 block">{pesosInWords(value)}</span>
              </p>
            ) : null}
          </div>
        </Card>
      ) : null}

      {stepId === "security" ? (
        <Card title="Bid security" description="As required by the bidding documents. It is sealed with the bid and checked by the BAC at the opening.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Form of bid security" htmlFor="security-form" hint="For example, the type of instrument and its number. Leave blank if none is required.">
              <Input id="security-form" maxLength={64} value={securityForm} onChange={(event) => setSecurityForm(event.target.value)} />
            </Field>
            <Field label="Amount" htmlFor="security-amount" hint="Leave blank if the form has no amount." error={errors.securityAmount}>
              <MoneyInput id="security-amount" value={securityAmount} invalid={Boolean(errors.securityAmount)} placeholder="0.00" onChange={(next) => (setSecurityAmount(next), setErrors((previous) => ({ ...previous, securityAmount: "" })))} />
            </Field>
          </div>
        </Card>
      ) : null}

      {stepId === "review" ? (
        <>
          <Card title="Review your sealed package">
            <div className="divide-y divide-slate-100">
              <SummaryRow label="Procurement" value={`${opportunity.reference} — ${opportunity.title}`} />
              <SummaryRow label="Files in the sealed package" value={`${files.length} attached · ${registryDocuments.length} registration documents on file`} onEdit={() => setStep(0)} />
              <SummaryRow
                label="Bid price"
                value={
                  <span className="inline-flex flex-wrap items-center gap-2">
                    <span className="tabular-nums">{showAmount ? formatMoney(value) : "₱ ••••••••••"}</span>
                    <Button size="xs" variant="ghost" icon={showAmount ? EyeOff : Eye} onClick={() => setShowAmount((shown) => !shown)}>
                      {showAmount ? "Hide" : "Show"}
                    </Button>
                    <Badge icon={Lock}>Sealed on submission</Badge>
                  </span>
                }
                onEdit={() => setStep(1)}
              />
              <SummaryRow label="Bid security" value={securityForm.trim() ? `${securityForm.trim()}${securityAmount.trim() ? ` · ${formatMoney(clean(securityAmount))}` : ""}` : "None stated"} onEdit={() => setStep(2)} />
            </div>
          </Card>
          <Card title="Declarations">
            <div className="space-y-4">
              {declarationItems.map((item) => (
                <div key={item.id}>
                  <Checkbox
                    label={item.label}
                    description={item.description}
                    checked={declarations[item.id] ?? false}
                    onChange={(event) => {
                      setDeclarations((previous) => ({ ...previous, [item.id]: event.target.checked }));
                      setErrors((previous) => ({ ...previous, [`declaration-${item.id}`]: "" }));
                    }}
                  />
                  {errors[`declaration-${item.id}`] ? <p className="ml-7 mt-1 text-xs font-medium text-red-600">{errors[`declaration-${item.id}`]}</p> : null}
                </div>
              ))}
            </div>
          </Card>
        </>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        {step > 0 ? (
          <Button variant="secondary" icon={ArrowLeft} onClick={() => setStep(step - 1)} disabled={submitting}>
            Back
          </Button>
        ) : (
          <Link href={routes.portalOpportunity(opportunity.activityId)} className="text-sm font-medium text-slate-600 hover:text-slate-900">
            Cancel
          </Link>
        )}
        <div className="flex items-center gap-3">
          <p className="hidden text-xs text-slate-500 sm:block">Entries are kept only while this page is open.</p>
          {step < STEPS.length - 1 ? (
            <Button iconRight={ArrowRight} onClick={goNext}>
              Continue
            </Button>
          ) : (
            <Button icon={submitting ? undefined : Send} loading={submitting} onClick={goNext}>
              Submit sealed bid
            </Button>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Submit your sealed bid?"
        message={`Your bid for ${opportunity.reference} will be sealed and time-stamped, and you will receive a receipt with a SHA-256 hash. You can withdraw it before ${formatDateTime(opportunity.deadline)}.`}
        confirmLabel="Seal and submit"
        onConfirm={() => finalize()}
      />
    </div>
  );
}
