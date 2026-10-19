"use client";

import { prepareCaf as prepareCafOnServer } from "@/lib/api/procurement-commands";
import { BUDGET_FROM_API } from "@/config/env";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DescriptionList } from "@/components/ui/data-display";
import { Alert } from "@/components/ui/feedback";
import { Field, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { compareAmounts, subtractAmounts } from "@/lib/decimal";
import { formatDate, formatMoney } from "@/lib/format";
import { updateRecord } from "@/mock/actions";
import { balanceFor, maxAmount, reservedForPr } from "@/mock/modules/budget/balances";
import { BUDGET_FY, OBJECTS_OF_EXPENDITURE } from "@/mock/modules/budget/constants";
import type { Caf } from "@/mock/modules/budget/types";
import { officeName } from "@/mock/people";
import { actorOf, useSession } from "@/mock/session";
import { prepareCafFromPr, resolveCafFunding } from "./effects";
import type { PurchaseRequestLite } from "./external";
import { PendingNote, fundTitle } from "./ui";
import { useBudgetData } from "./use-budget";

const OBJECT_OPTIONS = OBJECTS_OF_EXPENDITURE.map((value) => ({ value, label: value }));

/* ------------------------------------------------------------ Prepare CAF */

/** Prepare a CAF from an approved Purchase Request (the Budget Section's intake). */
export function PrepareCafModal({ pr, onClose, onPrepared }: { pr: PurchaseRequestLite | null; onClose: () => void; onPrepared: (id: string) => void }) {
  return pr ? <PrepareCafBody pr={pr} onClose={onClose} onPrepared={onPrepared} /> : null;
}

function PrepareCafBody({ pr, onClose, onPrepared }: { pr: PurchaseRequestLite; onClose: () => void; onPrepared: (id: string) => void }) {
  const { user } = useSession();
  const toast = useToast();
  const { funds, finalPpmps, allocations, ledger } = useBudgetData();
  const [objectOfExpenditure, setObjectOfExpenditure] = useState("");
  const [purpose, setPurpose] = useState(`${pr.title} for the ${officeName(pr.officeId)}`);
  const [errors, setErrors] = useState<{ object?: string; purpose?: string }>({});

  const funding = resolveCafFunding(pr, { funds, finalPpmps, allocations });
  const balance = balanceFor(allocations, ledger, pr.fiscalYear ?? BUDGET_FY, funding.divisionId, funding.fundId);
  const held = maxAmount(reservedForPr(ledger, pr.id, funding.fundId), "0.00");
  const needed = subtractAmounts(pr.total, held);
  const sufficient = compareAmounts(needed, balance.available) <= 0;

  async function prepare() {
    if (!user) {
      return;
    }

    const next: { object?: string; purpose?: string } = {};

    if (!objectOfExpenditure) next.object = "Choose the object of expenditure.";
    if (purpose.trim().length < 10) next.purpose = "State the purpose (at least 10 characters).";

    setErrors(next);

    if (next.object || next.purpose) {
      return;
    }

    if (BUDGET_FROM_API) {
      const outcome = await prepareCafOnServer(pr.id, objectOfExpenditure, purpose.trim());

      if (!outcome.ok) {
        setErrors({ object: outcome.error });
        return;
      }

      toast.success("CAF prepared", `The CAF for ${pr.number} is ready. Issuing it assigns the number and locks the amount.`);
      onPrepared(outcome.value);

      return;
    }

    const id = prepareCafFromPr(pr, { objectOfExpenditure, purpose: purpose.trim() }, actorOf(user));
    toast.success("CAF prepared", `The CAF for ${pr.number} is ready for review. Issuing it assigns the number and locks the amount.`);
    onPrepared(id);
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={`Prepare CAF — ${pr.number}`}
      description="The CAF is prepared from the approved Purchase Request. The number is assigned and the amount locked only when the Budget Officer issues it."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void prepare()}>Prepare CAF</Button>
        </>
      }
    >
      <div className="space-y-5">
        <DescriptionList
          items={[
            { label: "Purchase Request", value: `${pr.number} — ${pr.title}`, span: 2 },
            { label: "Requesting office", value: officeName(pr.officeId) },
            { label: "Amount to certify", value: <span className="font-semibold">{formatMoney(pr.total)}</span> },
            { label: "Final PPMP item", value: pr.ppmpItemId ? pr.ppmpItemId.toUpperCase() : "—" },
            { label: "Final APP item", value: pr.appItemId ? pr.appItemId.toUpperCase() : "—" },
            { label: "Charged to", value: `${fundTitle(funds, funding.fundId)} · ${officeName(funding.divisionId, true)}`, span: 2 },
            { label: "PR approved", value: formatDate(pr.approvedAt) },
          ]}
        />

        {sufficient ? (
          <Alert tone="success" title="Funds available">
            {officeName(funding.divisionId, true)} has {formatMoney(balance.available)} available on this fund{compareAmounts(held, "0") > 0 ? `, plus ${formatMoney(held)} already reserved for ${pr.number}` : ""}.
          </Alert>
        ) : (
          <Alert tone="warning" title="Balance not enough to issue">
            {officeName(funding.divisionId, true)} has only {formatMoney(balance.available)} available on this fund. The CAF can be prepared, but it cannot be issued until the allocation is augmented.
          </Alert>
        )}

        <Field label="Object of expenditure" htmlFor="caf-object" required error={errors.object}>
          <Select
            id="caf-object"
            value={objectOfExpenditure}
            invalid={Boolean(errors.object)}
            placeholder="Choose…"
            onChange={(event) => setObjectOfExpenditure(event.target.value)}
            options={OBJECT_OPTIONS}
          />
        </Field>
        <Field label="Purpose" htmlFor="caf-purpose" required error={errors.purpose}>
          <Textarea id="caf-purpose" rows={2} value={purpose} invalid={Boolean(errors.purpose)} onChange={(event) => setPurpose(event.target.value)} />
        </Field>
        <PendingNote question="question B3">Object-of-expenditure accounts follow the BRHMC chart of accounts, which is awaiting confirmation.</PendingNote>
      </div>
    </Modal>
  );
}

/* --------------------------------------------------------------- Edit CAF */

/** Correct the object of expenditure or purpose of a prepared (not yet issued) CAF. */
export function EditCafModal({ caf, open, onClose }: { caf: Caf; open: boolean; onClose: () => void }) {
  return open ? <EditCafBody caf={caf} onClose={onClose} /> : null;
}

function EditCafBody({ caf, onClose }: { caf: Caf; onClose: () => void }) {
  const { user } = useSession();
  const toast = useToast();
  const [objectOfExpenditure, setObjectOfExpenditure] = useState(caf.objectOfExpenditure);
  const [purpose, setPurpose] = useState(caf.purpose);
  const [error, setError] = useState<string | null>(null);
  const options = OBJECT_OPTIONS.some((option) => option.value === caf.objectOfExpenditure) ? OBJECT_OPTIONS : [{ value: caf.objectOfExpenditure, label: caf.objectOfExpenditure }, ...OBJECT_OPTIONS];

  function save() {
    if (!user) {
      return;
    }

    if (purpose.trim().length < 10) {
      setError("State the purpose (at least 10 characters).");
      return;
    }

    updateRecord<Caf>("cafs", caf.id, { objectOfExpenditure, purpose: purpose.trim() }, actorOf(user), `Edited CAF details for ${caf.prNo}`, { historyAction: "Edited certificate details" });
    toast.success("CAF details updated", "The certified amount is unchanged and still follows the Purchase Request.");
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Edit CAF details"
      description="Details can be corrected until the CAF is issued. The amount follows the Purchase Request."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save}>Save details</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Object of expenditure" htmlFor="edit-caf-object" required>
          <Select id="edit-caf-object" value={objectOfExpenditure} onChange={(event) => setObjectOfExpenditure(event.target.value)} options={options} />
        </Field>
        <Field label="Purpose" htmlFor="edit-caf-purpose" required error={error}>
          <Textarea
            id="edit-caf-purpose"
            rows={3}
            value={purpose}
            invalid={error !== null}
            onChange={(event) => {
              setPurpose(event.target.value);
              setError(null);
            }}
          />
        </Field>
      </div>
    </Modal>
  );
}
