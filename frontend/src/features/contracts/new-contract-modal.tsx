"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { FilePlus2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";
import { Field, FileChip, FileDrop, Input, Select, Textarea, type PickedFile } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { routes } from "@/config/routes";
import { createContract } from "@/lib/api/procurement-commands";
import { formatMoney } from "@/lib/format";
import { addRecord, newId, nowIso, updateRecord } from "@/mock/actions";
import { DEMO_TODAY } from "@/mock/clock";
import { supplierById, supplierName } from "@/mock/directory";
import { useCollection } from "@/mock/hooks";
import { nextNumber } from "@/mock/modules/contracts/logic";
import { signatureLadder } from "@/mock/modules/contracts/seed-builders";
import type { Award, Contract } from "@/mock/modules/contracts/types";
import { canSeeOffice, officeById } from "@/mock/people";
import { actorOf, useSession } from "@/mock/session";
import { SPINE } from "@/mock/spine";
import { addDays } from "./format";

/** Days assumed between contract creation and NTP receipt, for the estimated completion date only. */
const EXPECTED_DAYS_TO_NTP = 14;

export function NewContractModal({ open, onClose, awardId }: { open: boolean; onClose: () => void; awardId?: string }) {
  if (!open) {
    return null;
  }

  return <NewContractBody onClose={onClose} presetAwardId={awardId} />;
}

type Errors = Partial<Record<"award" | "days" | "terms" | "warranty" | "head" | "headTitle" | "rep" | "repTitle" | "milestone", string>>;

function NewContractBody({ onClose, presetAwardId }: { onClose: () => void; presetAwardId?: string }) {
  const router = useRouter();
  const toast = useToast();
  const { user } = useSession();
  const awards = useCollection<Award>("awards");
  const contracts = useCollection<Contract>("contracts");

  const eligible = useMemo(
    () =>
      awards.filter(
        (award) =>
          award.status === "noa_issued" &&
          !award.contractId &&
          !contracts.some((contract) => contract.awardId === award.id) &&
          (user ? canSeeOffice(user, award.officeId) : false),
      ),
    [awards, contracts, user],
  );

  function defaultsFor(id: string) {
    const award = eligible.find((item) => item.id === id);
    const supplier = supplierById(award?.supplierId);
    const office = officeById(award?.officeId);

    return {
      rep: supplier?.contactName ?? "",
      repTitle: supplier ? [supplier.contactPosition, supplier.name].filter(Boolean).join(", ") : "",
      head: office?.headName ?? "",
      headTitle: office ? `Head, ${office.name}` : "",
      milestone: award ? `Delivery — ${award.title}` : "",
    };
  }

  const firstId = presetAwardId && eligible.some((item) => item.id === presetAwardId) ? presetAwardId : (eligible[0]?.id ?? "");
  const initial = defaultsFor(firstId);
  const [awardId, setAwardId] = useState(firstId);
  const [days, setDays] = useState("60");
  const [terms, setTerms] = useState("");
  const [warranty, setWarranty] = useState("");
  const [rep, setRep] = useState(initial.rep);
  const [repTitle, setRepTitle] = useState(initial.repTitle);
  const [head, setHead] = useState(initial.head);
  const [headTitle, setHeadTitle] = useState(initial.headTitle);
  const [milestoneTitle, setMilestoneTitle] = useState(initial.milestone);
  const [file, setFile] = useState<PickedFile | null>(null);
  const [errors, setErrors] = useState<Errors>({});

  const award = eligible.find((item) => item.id === awardId);
  const number = nextNumber("CTR-2026-", [...contracts.map((contract) => contract.number), ...SPINE.map((project) => project.contractNo)]);
  const dayCount = Number.parseInt(days, 10);
  const estimatedCompletion = Number.isFinite(dayCount) && dayCount > 0 ? addDays(DEMO_TODAY, EXPECTED_DAYS_TO_NTP + dayCount) : null;

  function chooseAward(id: string) {
    const defaults = defaultsFor(id);

    setAwardId(id);
    setRep(defaults.rep);
    setRepTitle(defaults.repTitle);
    setHead(defaults.head);
    setHeadTitle(defaults.headTitle);
    setMilestoneTitle(defaults.milestone);
    setErrors({});
  }

  async function submit() {
    if (!user || !award || !award.noaNo) return;

    const next: Errors = {};

    if (!Number.isInteger(dayCount) || dayCount < 1 || dayCount > 1095) next.days = "Enter the contract time in calendar days (1 to 1,095).";
    if (terms.trim().length < 20) next.terms = "Describe the delivery or service terms (at least 20 characters).";
    if (warranty.trim().length < 10) next.warranty = "State the warranty terms (at least 10 characters).";
    // Connected mode: signatory names are entered as each signature is recorded.
    if (!PROCUREMENT_FROM_API) {
      if (rep.trim().length < 3) next.rep = "Enter the supplier's authorised representative.";
      if (repTitle.trim().length < 3) next.repTitle = "Enter the representative's position.";
      if (head.trim().length < 3) next.head = "Enter the end-user head who signs the contract.";
      if (headTitle.trim().length < 3) next.headTitle = "Enter the end-user head's position.";
    }
    if (milestoneTitle.trim().length < 5) next.milestone = "Name the first deliverable.";

    setErrors(next);

    if (Object.keys(next).length > 0 || !estimatedCompletion) return;

    if (PROCUREMENT_FROM_API) {
      // Milestones are added once the contract is signed, so the first deliverable is stated in the terms.
      const contractTerms = [terms.trim(), `First deliverable: ${milestoneTitle.trim()}`, `Warranty: ${warranty.trim()}`].join("\n\n");
      const created = await createContract(award.activityId, { terms: contractTerms, deliveryPeriod: `${dayCount} calendar days` });

      if (!created.ok) {
        toast.error("Contract not created", created.error);
        return;
      }

      toast.success("Contract draft created", "The Legal Unit records its review next.");
      onClose();
      router.push(routes.contract(created.value));
      return;
    }

    const at = nowIso();
    const id = number.toLowerCase();
    const contract: Contract = {
      id,
      status: "draft",
      number,
      title: award.title,
      projectKey: award.projectKey,
      awardId: award.id,
      noaNo: award.noaNo,
      activityId: award.activityId,
      activityRef: award.activityRef,
      officeId: award.officeId,
      supplierId: award.supplierId,
      category: award.category,
      fundSource: award.fundSource,
      abc: award.abc,
      originalAmount: award.amount,
      amount: award.amount,
      contractDays: dayCount,
      completionDate: estimatedCompletion,
      deliveryTerms: terms.trim(),
      warranty: warranty.trim(),
      endUserHead: { name: head.trim(), title: headTitle.trim() },
      signatures: signatureLadder({ supplier: [rep.trim(), repTitle.trim()], head: [head.trim(), headTitle.trim()] }),
      performanceSecurity: [],
      ntp: null,
      milestones: [
        {
          id: newId("ms"),
          sequence: 1,
          title: milestoneTitle.trim(),
          deliverable: terms.trim(),
          dueDate: estimatedCompletion,
          dueBasis: `Within ${dayCount} calendar days of NTP receipt`,
          amount: award.amount,
          responsible: `${supplierName(award.supplierId)} (delivery) · end-user office (acceptance)`,
        },
      ],
      deliveries: [],
      payments: [],
      versions: [],
      variations: [],
      closeout: null,
      rating: null,
      documents: file
        ? [{ id: newId("doc"), name: file.name, kind: "Contract draft", fileType: file.fileType, sizeKb: file.sizeKb, version: 1, status: "pending_review", uploadedAt: at, uploadedBy: user.name }]
        : [],
      history: [
        {
          id: newId("his"),
          at,
          actorId: user.id,
          actorName: user.name,
          actorRole: user.primaryRole.name,
          action: `Created contract draft from award ${award.number}`,
          actionCode: "create",
          toStatus: "draft",
          note: file ? `Contract draft ${file.name} attached.` : "Contract draft document still to be attached.",
        },
      ],
      createdAt: at,
      updatedAt: at,
    };

    const actor = actorOf(user);
    addRecord("contracts", contract, actor, `Created contract ${number} from ${award.number}`);
    updateRecord<Award>("awards", award.id, { contractId: id }, actor, `Contract ${number} prepared from ${award.number}`, { historyAction: `Contract ${number} prepared from this award` });
    toast.success(`Contract ${number} created`, file ? "Submit it for legal review when ready." : "Attach the contract draft, then submit it for legal review.");
    onClose();
    router.push(routes.contract(id));
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title="New contract"
      description="Prepare the contract from an award whose Notice of Award has been issued. The amount always equals the awarded amount."
      footer={
        eligible.length > 0 ? (
          <>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button icon={FilePlus2} onClick={() => void submit()}>
              Create contract draft
            </Button>
          </>
        ) : (
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        )
      }
    >
      {eligible.length === 0 ? (
        <EmptyState icon={FilePlus2} title="No award is waiting for a contract" description="A contract can be prepared once the HoPE has issued the Notice of Award." compact />
      ) : (
        <div className="space-y-4">
          <Field label="Award" htmlFor="ctr-award" required error={errors.award}>
            <Select
              id="ctr-award"
              value={awardId}
              disabled={Boolean(presetAwardId) && awardId === presetAwardId}
              onChange={(event) => chooseAward(event.target.value)}
              options={eligible.map((item) => ({ value: item.id, label: `${item.noaNo} — ${item.title}` }))}
            />
          </Field>
          {award ? (
            <div className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-sm sm:grid-cols-3">
              <p>
                <span className="block text-xs text-slate-500">Contract no.</span>
                <span className="font-medium tabular-nums text-slate-900">{PROCUREMENT_FROM_API ? "Assigned when created" : number}</span>
              </p>
              <p>
                <span className="block text-xs text-slate-500">Supplier</span>
                <span className="font-medium text-slate-900">{supplierName(award.supplierId)}</span>
              </p>
              <p>
                <span className="block text-xs text-slate-500">Contract amount (from the NOA)</span>
                <span className="font-medium tabular-nums text-slate-900">{formatMoney(award.amount)}</span>
              </p>
            </div>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Contract time (calendar days)" htmlFor="ctr-days" required error={errors.days} hint={estimatedCompletion ? `Estimated completion ${estimatedCompletion}; fixed when the NTP receipt is recorded.` : undefined}>
              <Input id="ctr-days" inputMode="numeric" value={days} invalid={Boolean(errors.days)} onChange={(event) => setDays(event.target.value.replace(/\D/g, ""))} />
            </Field>
            <Field label="First deliverable" htmlFor="ctr-ms" required error={errors.milestone} hint="More milestones can be added on the Implementation tab.">
              <Input id="ctr-ms" value={milestoneTitle} invalid={Boolean(errors.milestone)} onChange={(event) => setMilestoneTitle(event.target.value)} />
            </Field>
          </div>
          <Field label="Delivery or service terms" htmlFor="ctr-terms" required error={errors.terms}>
            <Textarea id="ctr-terms" rows={3} value={terms} invalid={Boolean(errors.terms)} placeholder="What is delivered, where, and on what schedule." onChange={(event) => setTerms(event.target.value)} />
          </Field>
          <Field label="Warranty" htmlFor="ctr-warranty" required error={errors.warranty}>
            <Textarea id="ctr-warranty" rows={2} value={warranty} invalid={Boolean(errors.warranty)} onChange={(event) => setWarranty(event.target.value)} />
          </Field>
          <div className={PROCUREMENT_FROM_API ? "hidden" : "grid gap-4 sm:grid-cols-2"}>
            <Field label="Supplier's authorised representative" htmlFor="ctr-rep" required error={errors.rep}>
              <Input id="ctr-rep" value={rep} invalid={Boolean(errors.rep)} onChange={(event) => setRep(event.target.value)} />
            </Field>
            <Field label="Representative's position" htmlFor="ctr-rep-title" required error={errors.repTitle}>
              <Input id="ctr-rep-title" value={repTitle} invalid={Boolean(errors.repTitle)} onChange={(event) => setRepTitle(event.target.value)} />
            </Field>
            <Field label="End-user head" htmlFor="ctr-head" required error={errors.head}>
              <Input id="ctr-head" value={head} invalid={Boolean(errors.head)} onChange={(event) => setHead(event.target.value)} />
            </Field>
            <Field label="End-user head's position" htmlFor="ctr-head-title" required error={errors.headTitle}>
              <Input id="ctr-head-title" value={headTitle} invalid={Boolean(errors.headTitle)} onChange={(event) => setHeadTitle(event.target.value)} />
            </Field>
          </div>
          {PROCUREMENT_FROM_API ? null : (
            <Field label="Contract draft" hint="Optional now — required before the contract can go to legal review.">
              {file ? <FileChip file={file} onRemove={() => setFile(null)} /> : <FileDrop onPick={setFile} accept=".pdf,.docx" hint="PDF or DOCX up to 10 MB" />}
            </Field>
          )}
        </div>
      )}
    </Modal>
  );
}
