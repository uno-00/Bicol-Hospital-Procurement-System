"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, CircleCheck, Eye, EyeOff, Lock, Paperclip, Pencil, Send, ShieldCheck } from "lucide-react";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button, LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { RefCode, Stepper } from "@/components/ui/data-display";
import { Alert } from "@/components/ui/feedback";
import { Checkbox, Field, FileChip, Input, MoneyInput, type PickedFile } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { routes } from "@/config/routes";
import { cn } from "@/lib/cn";
import { compareAmounts, isValidAmount, toCentavos } from "@/lib/decimal";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import { FINANCIAL_PROPOSAL_DOCS, type BidDocumentSlot } from "@/mock/modules/suppliers/opportunities";
import { BID_SECURITY_FORMS, checklistFor, participationBlocker, percentOfAmount, type SecurityFormCode } from "@/mock/modules/suppliers/rules";
import type { BidSubmissionRecord, SupplierParticipation, SupplierProfile } from "@/mock/modules/suppliers/types";
import { submitSealedBid, type SealedBidReceipt } from "./actions";
import { pesosInWords } from "./amount-words";
import { ConnectedBidWizard } from "./bid-wizard-connected";
import { SampleValue } from "./disclosure";
import { DOCUMENT_STATE_META } from "./labels";
import { intakeMessage, isPastDemoNow, type Opportunity } from "./opportunities";
import type { PortalContext } from "./portal";
import { SubmissionReceipt } from "./receipt";

const STEPS = [
  { id: "eligibility", label: "Eligibility documents" },
  { id: "technical", label: "Technical proposal" },
  { id: "financial", label: "Financial proposal" },
  { id: "security", label: "Bid security" },
  { id: "review", label: "Review & submit" },
];

const FINANCIAL_DOCS = FINANCIAL_PROPOSAL_DOCS;

const ACCEPTED = ".pdf,.docx,.xlsx,.jpg,.png";

function fileTypeOf(name: string): PickedFile["fileType"] {
  const extension = name.split(".").pop()?.toLowerCase() ?? "";

  if (extension === "docx" || extension === "doc") return "docx";
  if (extension === "xlsx" || extension === "xls") return "xlsx";
  if (extension === "jpg" || extension === "jpeg") return "jpg";
  if (extension === "png") return "png";

  return "pdf";
}

/** Compact per-document attachment row used inside the wizard. */
function AttachmentSlot({ slot, file, error, onPick, onRemove }: { slot: BidDocumentSlot; file: PickedFile | null; error?: string; onPick: (file: PickedFile) => void; onRemove: () => void }) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <li className={cn("px-4 py-3", error && "bg-red-50/40")}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-60">
          <p className="text-sm font-medium text-slate-900">
            {slot.label}
            {slot.required ? <span className="ml-0.5 text-red-600" aria-hidden>*</span> : <span className="ml-2 text-xs font-normal text-slate-500">Optional</span>}
          </p>
          {slot.hint ? <p className="mt-0.5 text-xs text-slate-500">{slot.hint}</p> : null}
        </div>
        {!file ? (
          <Button size="sm" variant="secondary" icon={Paperclip} onClick={() => inputRef.current?.click()}>
            Attach file
          </Button>
        ) : null}
      </div>
      {file ? (
        <div className="mt-2">
          <FileChip file={file} onRemove={onRemove} />
        </div>
      ) : null}
      {error ? (
        <p className="mt-1.5 text-xs font-medium text-red-600" role="alert">
          {error}
        </p>
      ) : null}
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED}
        className="sr-only"
        aria-label={`Attach ${slot.label}`}
        onChange={(event) => {
          const picked = event.target.files?.[0];

          if (picked) {
            onPick({ name: picked.name, sizeKb: Math.max(1, Math.round(picked.size / 1024)), fileType: fileTypeOf(picked.name) });
          }

          event.target.value = "";
        }}
      />
    </li>
  );
}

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

export interface BidWizardProps {
  opportunity: Opportunity;
  profile: SupplierProfile;
  participation: SupplierParticipation | undefined;
  existingSubmission: BidSubmissionRecord | undefined;
  portal: PortalContext;
}

type Errors = Record<string, string>;

/**
 * Bid submission wizard (docs/06 SUP-07/08). The amount entered in the
 * financial step is never stored: only receipt metadata is recorded, and the
 * sealed package stays unreadable until the authorised opening.
 */
export function BidSubmissionWizard(props: BidWizardProps) {
  return PROCUREMENT_FROM_API ? <ConnectedBidWizard {...props} /> : <SampleBidWizard {...props} />;
}

function SampleBidWizard({ opportunity, profile, participation, existingSubmission, portal }: BidWizardProps) {
  const toast = useToast();
  const [step, setStep] = useState(0);
  const [files, setFiles] = useState<Record<string, PickedFile | null>>({});
  const [amount, setAmount] = useState("");
  const [amountConfirm, setAmountConfirm] = useState("");
  const [showAmount, setShowAmount] = useState(false);
  const [securityForm, setSecurityForm] = useState<SecurityFormCode | "">("");
  const [securityIssuer, setSecurityIssuer] = useState("");
  const [securityReference, setSecurityReference] = useState("");
  const [declarations, setDeclarations] = useState<Record<string, boolean>>({});
  const [signatory, setSignatory] = useState(portal.account?.name ?? "");
  const [signatoryPosition, setSignatoryPosition] = useState(portal.account?.position ?? "");
  const [errors, setErrors] = useState<Errors>({});
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState<SealedBidReceipt | null>(null);

  const registryDocuments = useMemo(() => checklistFor(profile).filter((item) => item.current), [profile]);
  const detail = opportunity.detail;
  const security = BID_SECURITY_FORMS.find((form) => form.code === securityForm);
  const securityAmount = security && security.percent > 0 ? percentOfAmount(opportunity.abc, security.percent) : "0.00";
  const securitySlot: BidDocumentSlot = {
    code: "proof",
    label: securityForm === "declaration" ? "Notarised Bid Securing Declaration" : "Proof of bid security (scanned instrument or official receipt)",
    required: true,
  };

  const declarationItems = [
    ...detail.bulletins.map((bulletin) => ({ id: `bulletin-${bulletin.id}`, label: `I have read and complied with ${bulletin.number}`, description: `Issued ${formatDate(bulletin.issuedAt)} — ${bulletin.title}.` })),
    { id: "truthful", label: "The documents are true and correct copies", description: "The company is not blacklisted or suspended by any government agency, and the statements in the omnibus sworn statement remain true." },
    { id: "sealed", label: "I understand the bid will be sealed", description: `It cannot be read by anyone until the authorised opening, and cannot be changed or replaced after the deadline of ${formatDateTime(opportunity.deadline)}.` },
    { id: "authority", label: `I am authorised to submit this bid for ${profile.name}`, description: "The authority of the signatory is attached with the eligibility documents." },
  ];

  const key = (group: string, code: string) => `${group}:${code}`;
  const attached = Object.entries(files).filter((entry): entry is [string, PickedFile] => entry[1] !== null);

  function setFile(fileKey: string, file: PickedFile | null) {
    setFiles((previous) => ({ ...previous, [fileKey]: file }));
    setErrors((previous) => ({ ...previous, [fileKey]: "" }));
  }

  function missingSlots(group: string, slots: BidDocumentSlot[]): Errors {
    const found: Errors = {};

    for (const slot of slots) {
      if (slot.required && !files[key(group, slot.code)]) {
        found[key(group, slot.code)] = "Attach this document to continue.";
      }
    }

    return found;
  }

  function validateStep(index: number): Errors {
    if (index === 0) return missingSlots("eligibility", detail.eligibilityDocs);
    if (index === 1) return missingSlots("technical", detail.technicalDocs);

    if (index === 2) {
      const found = missingSlots("financial", FINANCIAL_DOCS);
      const clean = amount.trim().replaceAll(",", "");

      if (!isValidAmount(clean) || toCentavos(clean) <= BigInt(0)) {
        found.amount = "Enter your total bid price in pesos, for example 11,980,000.00.";
      } else if (compareAmounts(clean, opportunity.abc) > 0) {
        found.amount = `Your bid is above the ABC of ${formatMoney(opportunity.abc)}. Bids above the ABC are disqualified.`;
      } else if (compareAmounts(clean, amountConfirm.trim().replaceAll(",", "") || "0") !== 0) {
        found.amountConfirm = "The two amounts do not match. Re-enter the same total bid price.";
      }

      return found;
    }

    if (index === 3) {
      const found: Errors = {};

      if (opportunity.negotiated) {
        return found;
      }

      if (!securityForm) {
        found.securityForm = "Choose the form of your bid security.";
        return found;
      }

      if (securityForm !== "declaration") {
        if (securityIssuer.trim().length < 3) found.securityIssuer = "Enter the issuing bank or surety company.";
        if (securityReference.trim().length < 3) found.securityReference = "Enter the instrument or receipt number.";
      }

      if (!files[key("security", "proof")]) {
        found[key("security", "proof")] = "Attach the proof of bid security.";
      }

      return found;
    }

    const found: Errors = {};

    for (const item of declarationItems) {
      if (!declarations[item.id]) found[`declaration-${item.id}`] = "Confirm this declaration to submit.";
    }

    if (signatory.trim().length < 3) found.signatory = "Enter the name of the authorised signatory.";
    if (signatoryPosition.trim().length < 2) found.signatoryPosition = "Enter the signatory's position.";

    return found;
  }

  function goNext() {
    const found = validateStep(step);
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

  async function finalize() {
    if (!portal.actor || !participation) {
      return;
    }

    setSubmitting(true);

    try {
      const result = await submitSealedBid({
        supplierId: profile.id,
        supplierName: profile.name,
        activityId: opportunity.activityId,
        activityRef: opportunity.reference,
        participationId: participation.id,
        documents: attached.map(([slot, file]) => ({ slot, name: file.name, sizeKb: file.sizeKb })),
        bidSecurity: !opportunity.negotiated && security ? { form: security.label, amount: securityAmount } : null,
        sealedPayload: amount.trim().replaceAll(",", ""),
        actor: portal.actor,
      });

      // The amount is not kept anywhere once the package is sealed.
      setAmount("");
      setAmountConfirm("");
      setReceipt(result);
      toast.success("Sealed bid submitted", `Receipt ${result.receiptNo} — keep it for your records.`);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      toast.error("The bid could not be submitted", "Nothing was recorded. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (receipt) {
    return (
      <div className="space-y-6">
        <Alert tone="success" icon={ShieldCheck} title="Your sealed bid was received">
          Keep the receipt number and hash. You may withdraw the bid before the deadline from the opportunity page; after {formatDateTime(opportunity.deadline)} it cannot be changed.
        </Alert>
        <SubmissionReceipt
          receipt={{
            receiptNo: receipt.receiptNo,
            receiptHash: receipt.receiptHash,
            submittedAt: receipt.submittedAt,
            activityRef: receipt.activityRef,
            activityTitle: opportunity.title,
            supplierName: profile.name,
            supplierTin: profile.tin,
            submittedBy: portal.account ? `${portal.account.name}, ${portal.account.position}` : undefined,
            documentsCount: receipt.documentsCount,
            bidSecurity: receipt.bidSecurity,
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
    participationBlocker(profile) ??
    (!portal.can("portal.bid.submit") ? "Your account cannot submit bids at the moment. Contact the BAC Secretariat." : null) ??
    (opportunity.deadlinePassed ? `The deadline for bids passed on ${formatDateTime(opportunity.deadline)}. Late bids are not accepted.` : null) ??
    (!opportunity.acceptingBids ? intakeMessage(opportunity) : null) ??
    (!participation || participation.status !== "joined" ? "Join this opportunity from the opportunity page before submitting a bid." : null);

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

  const cleanAmount = amount.trim().replaceAll(",", "");

  return (
    <div className="space-y-6">
      <Card>
        <Stepper steps={STEPS} current={step} />
      </Card>

      {step === 0 ? (
        <>
          <Card title="Registration documents on file" description="Current documents from your supplier registration are referenced automatically in the sealed package.">
            <ul className="grid gap-x-8 sm:grid-cols-2">
              {registryDocuments.map((item) => (
                <li key={item.requirement.code} className="flex items-center justify-between gap-2 border-b border-slate-100 py-2 text-sm">
                  <span className="min-w-0 truncate text-slate-800">{item.requirement.shortLabel}</span>
                  <StatusBadge label={DOCUMENT_STATE_META[item.state].label} tone={DOCUMENT_STATE_META[item.state].tone} />
                </li>
              ))}
            </ul>
          </Card>
          <Card title="Eligibility documents for this bid" description="Procurement-specific documents required by the bidding documents.">
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {detail.eligibilityDocs.map((slot) => (
                <AttachmentSlot
                  key={slot.code}
                  slot={slot}
                  file={files[key("eligibility", slot.code)] ?? null}
                  error={errors[key("eligibility", slot.code)]}
                  onPick={(file) => setFile(key("eligibility", slot.code), file)}
                  onRemove={() => setFile(key("eligibility", slot.code), null)}
                />
              ))}
            </ul>
          </Card>
        </>
      ) : null}

      {step === 1 ? (
        <Card title="Technical proposal" description="Show that the offered goods and services comply with Section VII (Technical Specifications) and every bid bulletin.">
          <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
            {detail.technicalDocs.map((slot) => (
              <AttachmentSlot
                key={slot.code}
                slot={slot}
                file={files[key("technical", slot.code)] ?? null}
                error={errors[key("technical", slot.code)]}
                onPick={(file) => setFile(key("technical", slot.code), file)}
                onRemove={() => setFile(key("technical", slot.code), null)}
              />
            ))}
          </ul>
        </Card>
      ) : null}

      {step === 2 ? (
        <Card title="Financial proposal">
          <div className="space-y-5">
            <Alert tone="info" icon={Lock} title="Encrypted on submission and unreadable by anyone until the authorised opening">
              Not even BRHMC administrators can see your bid price before the opening. The amount is checked against the ABC here, then sealed with your package; until the opening BRHMC sees only the time of submission, the receipt number and the hash.
            </Alert>
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {FINANCIAL_DOCS.map((slot) => (
                <AttachmentSlot
                  key={slot.code}
                  slot={slot}
                  file={files[key("financial", slot.code)] ?? null}
                  error={errors[key("financial", slot.code)]}
                  onPick={(file) => setFile(key("financial", slot.code), file)}
                  onRemove={() => setFile(key("financial", slot.code), null)}
                />
              ))}
            </ul>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Total bid price (inclusive of VAT and all charges)" htmlFor="bid-amount" required error={errors.amount} hint={`ABC: ${formatMoney(opportunity.abc)}`}>
                <MoneyInput
                  id="bid-amount"
                  value={amount}
                  invalid={Boolean(errors.amount)}
                  autoComplete="off"
                  placeholder="0.00"
                  onChange={(value) => {
                    setAmount(value);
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
                  onChange={(value) => {
                    setAmountConfirm(value);
                    setErrors((previous) => ({ ...previous, amountConfirm: "" }));
                  }}
                />
              </Field>
            </div>
            {isValidAmount(cleanAmount) && toCentavos(cleanAmount) > BigInt(0) ? (
              <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">
                <span className="text-[13px] text-slate-500">In words</span>
                <span className="mt-0.5 block">{pesosInWords(cleanAmount)}</span>
              </p>
            ) : null}
          </div>
        </Card>
      ) : null}

      {step === 3 && opportunity.negotiated ? (
        <Card title="Bid security">
          <Alert tone="info">A bid security is not required for a Request for Quotation under Small Value Procurement. Continue to review your quotation.</Alert>
        </Card>
      ) : null}

      {step === 3 && !opportunity.negotiated ? (
        <Card title="Bid security" description="Choose one form. Amounts are computed from the ABC.">
          <div className="space-y-5">
            <fieldset>
              <legend className="sr-only">Form of bid security</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {BID_SECURITY_FORMS.map((form) => {
                  const selected = securityForm === form.code;

                  return (
                    <label
                      key={form.code}
                      className={cn(
                        "flex cursor-pointer gap-3 rounded-lg border p-4 transition-colors",
                        selected ? "border-brand-600 ring-1 ring-brand-600" : "border-slate-200 hover:border-slate-300",
                      )}
                    >
                      <input
                        type="radio"
                        name="security-form"
                        value={form.code}
                        checked={selected}
                        onChange={() => {
                          setSecurityForm(form.code);
                          setErrors((previous) => ({ ...previous, securityForm: "" }));
                        }}
                        className="mt-1 size-4 accent-brand-600"
                      />
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-slate-900">{form.label}</span>
                        <span className="mt-0.5 block text-xs text-slate-500">{form.description}</span>
                        <span className="mt-2 block text-sm text-slate-800">
                          {form.percent === 0 ? (
                            "No amount posted"
                          ) : (
                            <SampleValue>
                              <span className="tabular-nums">
                                {form.percent}% of ABC · {formatMoney(percentOfAmount(opportunity.abc, form.percent))}
                              </span>
                            </SampleValue>
                          )}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
              {errors.securityForm ? <p className="mt-2 text-xs font-medium text-red-600">{errors.securityForm}</p> : null}
            </fieldset>

            {securityForm && securityForm !== "declaration" ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Issuing bank or surety company" htmlFor="security-issuer" required error={errors.securityIssuer}>
                  <Input id="security-issuer" value={securityIssuer} invalid={Boolean(errors.securityIssuer)} placeholder="e.g. Land Bank of the Philippines, Legazpi Branch" onChange={(event) => setSecurityIssuer(event.target.value)} />
                </Field>
                <Field label="Instrument or receipt no." htmlFor="security-reference" required error={errors.securityReference}>
                  <Input id="security-reference" value={securityReference} invalid={Boolean(errors.securityReference)} onChange={(event) => setSecurityReference(event.target.value)} />
                </Field>
              </div>
            ) : null}

            {securityForm ? (
              <ul className="rounded-lg border border-slate-200">
                <AttachmentSlot
                  slot={securitySlot}
                  file={files[key("security", "proof")] ?? null}
                  error={errors[key("security", "proof")]}
                  onPick={(file) => setFile(key("security", "proof"), file)}
                  onRemove={() => setFile(key("security", "proof"), null)}
                />
              </ul>
            ) : null}
            <p className="text-xs text-slate-500">The original instrument is presented at the bid opening. BRHMC validates it; the portal records that it was declared.</p>
          </div>
        </Card>
      ) : null}

      {step === 4 ? (
        <>
          <Card title="Review your sealed package">
            <div className="divide-y divide-slate-100">
              <SummaryRow label="Procurement" value={`${opportunity.reference} — ${opportunity.title}`} />
              <SummaryRow
                label="Eligibility documents"
                value={`${attached.filter(([fileKey]) => fileKey.startsWith("eligibility:")).length} attached · ${registryDocuments.length} registration documents referenced`}
                onEdit={() => setStep(0)}
              />
              <SummaryRow label="Technical proposal" value={`${attached.filter(([fileKey]) => fileKey.startsWith("technical:")).length} documents attached`} onEdit={() => setStep(1)} />
              <SummaryRow
                label="Financial proposal"
                value={
                  <span className="inline-flex flex-wrap items-center gap-2">
                    <span className="tabular-nums">{showAmount ? formatMoney(cleanAmount) : "₱ ••••••••••"}</span>
                    <Button size="xs" variant="ghost" icon={showAmount ? EyeOff : Eye} onClick={() => setShowAmount((value) => !value)}>
                      {showAmount ? "Hide" : "Show"}
                    </Button>
                    <Badge icon={Lock}>
                      Sealed on submission
                    </Badge>
                  </span>
                }
                onEdit={() => setStep(2)}
              />
              <SummaryRow
                label="Bid security"
                value={opportunity.negotiated ? "Not required for a Request for Quotation" : security ? `${security.label}${security.percent > 0 ? ` · ${formatMoney(securityAmount)}` : ""}` : "—"}
                onEdit={() => setStep(3)}
              />
              <SummaryRow label="Files in the sealed package" value={attached.length} />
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
              <div className="grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2">
                <Field label="Authorised signatory" htmlFor="signatory" required error={errors.signatory}>
                  <Input id="signatory" value={signatory} invalid={Boolean(errors.signatory)} onChange={(event) => setSignatory(event.target.value)} />
                </Field>
                <Field label="Position" htmlFor="signatory-position" required error={errors.signatoryPosition}>
                  <Input id="signatory-position" value={signatoryPosition} invalid={Boolean(errors.signatoryPosition)} onChange={(event) => setSignatoryPosition(event.target.value)} />
                </Field>
              </div>
            </div>
          </Card>
        </>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {step > 0 ? (
            <Button variant="secondary" icon={ArrowLeft} onClick={() => setStep(step - 1)} disabled={submitting}>
              Back
            </Button>
          ) : (
            <Link href={routes.portalOpportunity(opportunity.activityId)} className="text-sm font-medium text-slate-600 hover:text-slate-900">
              Cancel
            </Link>
          )}
        </div>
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
        message={
          <div className="space-y-2">
            <p>
              Your bid for <span className="font-medium text-slate-900">{opportunity.reference}</span> will be sealed and time-stamped, and you will receive a receipt with a SHA-256 hash.
            </p>
            <p className="flex items-start gap-1.5 text-xs text-slate-500">
              <CircleCheck className="mt-0.5 size-3.5 shrink-0 text-slate-400" aria-hidden />
              You can withdraw it before {formatDateTime(opportunity.deadline)}; after the deadline it cannot be changed.
            </p>
          </div>
        }
        confirmLabel="Seal and submit"
        stepUp
        onConfirm={() => {
          if (isPastDemoNow(opportunity.deadline)) {
            return "The deadline has passed. Late bids are rejected and the attempt is recorded.";
          }

          void finalize();
        }}
      />
    </div>
  );
}
