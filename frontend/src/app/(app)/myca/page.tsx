"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { FilePen, FilePlus2, Hourglass, ListOrdered, Send, ShieldCheck } from "lucide-react";
import { RequirePermission } from "@/components/access/guards";
import { MockBadge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Money } from "@/components/ui/data-display";
import { DataTable, type Column, type TableFilter } from "@/components/ui/data-table";
import { Alert } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { WorkflowStatusBadge } from "@/components/workflow/workflow-actions";
import { routes } from "@/config/routes";
import { MycaApplicabilityCard } from "@/features/bac/myca-applicability-card";
import { MycaFormModal } from "@/features/bac/myca-form-modal";
import { useActivityDirectory } from "@/features/bac/use-activity-directory";
import { sumAmounts } from "@/lib/decimal";
import { formatDate, formatMoneyCompact } from "@/lib/format";
import { useCollection } from "@/mock/hooks";
import { MYCA_EXPIRY_WARNING_DAYS, mycaValidity } from "@/mock/modules/bac/rules";
import { coverageLabel, fiscalYearsBetween, sumYearAmounts } from "@/mock/modules/bac/selectors";
import type { MycaRequest } from "@/mock/modules/bac/types";
import { mycaWorkflow } from "@/mock/modules/bac/workflows";
import { canSeeOffice, officeName } from "@/mock/people";
import { useSession } from "@/mock/session";

const PROCESS_STEPS: Array<{ title: string; detail: string; external?: boolean }> = [
  { title: "Request", detail: "The proponent office files the request with the cost charged to each fiscal year, the justification and the supporting documents." },
  { title: "Endorsement", detail: "The division head endorses, returns or rejects the request. The person who submitted it cannot endorse it." },
  { title: "Forwarding to DBM", detail: "The Budget Section forwards the endorsed request to DBM outside BPMS. BPMS only tracks it.", external: true },
  { title: "Recording the issued MYCA", detail: "When DBM issues the authority, the Budget Section records its reference, yearly amounts and validity from the certified copy.", external: true },
  { title: "MYCA gate", detail: "Before the procurement proceeds, BPMS checks that a recorded authority is valid for the project." },
];

function RequestLinks({ requests }: { requests: MycaRequest[] }) {
  return (
    <>
      {requests.map((request, index) => (
        <span key={request.id}>
          {index > 0 ? ", " : ""}
          <Link href={routes.mycaRequest(request.id)} className="font-medium underline">
            {request.number}
          </Link>
        </span>
      ))}
    </>
  );
}

function ProcessCard() {
  return (
    <Card title="How a MYCA is recorded" description="BPMS tracks the request; DBM issues the authority." icon={ListOrdered}>
      <ol className="space-y-3">
        {PROCESS_STEPS.map((step, index) => (
          <li key={step.title} className="flex gap-3">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-semibold text-brand-700">{index + 1}</span>
            <div className="min-w-0 text-sm">
              <p className="flex flex-wrap items-center gap-2 font-medium text-slate-900">
                {step.title}
                {step.external ? <MockBadge>Recorded by staff</MockBadge> : null}
              </p>
              <p className="text-slate-600">{step.detail}</p>
            </div>
          </li>
        ))}
      </ol>
    </Card>
  );
}

function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
  return count === 1 ? singular : pluralForm;
}

function MycaContent() {
  const { user, can } = useSession();
  const router = useRouter();
  const requests = useCollection<MycaRequest>("mycaRequests");
  const { byId: activities } = useActivityDirectory();
  const [creating, setCreating] = useState(false);

  const visible = useMemo(() => requests.filter((request) => user && canSeeOffice(user, request.officeId)), [requests, user]);

  if (!user) {
    return null;
  }

  const submitted = visible.filter((request) => request.status === "submitted");
  const endorsed = visible.filter((request) => request.status === "endorsed");
  const recorded = visible.filter((request) => request.status === "issued_recorded");
  const returned = visible.filter((request) => request.status === "returned");
  const inPreparation = visible.filter((request) => request.status === "draft" || request.status === "returned");
  const authorised = sumAmounts(recorded.map((request) => (request.issuance ? sumYearAmounts(request.issuance.yearlyAmounts) : "0")));
  const activityRef = (request: MycaRequest) => (request.activityId ? (activities.get(request.activityId)?.ref ?? request.activityId) : undefined);

  const officeOptions = Array.from(new Set(visible.map((request) => request.officeId)))
    .map((id) => ({ value: id, label: officeName(id, true) }))
    .sort((a, b) => a.label.localeCompare(b.label));
  const yearOptions = Array.from(new Set(visible.flatMap((request) => fiscalYearsBetween(request.startFiscalYear, request.endFiscalYear))))
    .sort((a, b) => a - b)
    .map((year) => ({ value: String(year), label: `FY ${year}` }));

  const columns: Column<MycaRequest>[] = [
    {
      key: "number",
      header: "Request",
      sortValue: (row) => row.number,
      cell: (row) => (
        <div className="min-w-64 max-w-md">
          <p className="font-mono text-xs text-slate-500">{row.number}</p>
          <p className="font-medium text-slate-900">{row.title}</p>
          <p className="text-xs text-slate-500">
            {officeName(row.officeId, true)} · {row.category}
          </p>
        </div>
      ),
    },
    {
      key: "link",
      header: "Proposal / activity",
      hideBelow: "lg",
      sortValue: (row) => activityRef(row) ?? row.proposalRef ?? "",
      cell: (row) => {
        const ref = activityRef(row);

        return (
          <div className="whitespace-nowrap text-xs">
            <p className={row.proposalRef ? "text-slate-700" : "text-slate-400"}>{row.proposalRef ?? "No proposal linked"}</p>
            <p className={ref ? "font-medium text-slate-700" : "text-slate-400"}>{ref ?? "Not yet in procurement"}</p>
          </div>
        );
      },
    },
    {
      key: "coverage",
      header: "Coverage",
      sortValue: (row) => row.startFiscalYear * 10_000 + row.endFiscalYear,
      cell: (row) => (
        <div className="whitespace-nowrap">
          <p className="font-medium text-slate-900">{coverageLabel(row.startFiscalYear, row.endFiscalYear)}</p>
          <p className="text-xs text-slate-500">
            {row.yearlyAmounts.length} fiscal {plural(row.yearlyAmounts.length, "year")}
          </p>
        </div>
      ),
    },
    {
      key: "years",
      header: "Amount per year",
      hideBelow: "md",
      cell: (row) => (
        <ul className="space-y-0.5 whitespace-nowrap text-xs tabular-nums">
          {row.yearlyAmounts.map((entry) => (
            <li key={entry.fiscalYear}>
              <span className="text-slate-500">FY {entry.fiscalYear}</span> <span className="font-medium text-slate-800">{formatMoneyCompact(entry.amount)}</span>
            </li>
          ))}
        </ul>
      ),
    },
    {
      key: "total",
      header: "Total cost",
      align: "right",
      sortValue: (row) => Number(row.totalCost),
      cell: (row) => <Money value={row.totalCost} className="whitespace-nowrap font-medium text-slate-900" />,
    },
    {
      key: "validity",
      header: "Validity",
      hideBelow: "md",
      sortValue: (row) => (row.status === "issued_recorded" && row.issuance ? row.issuance.validTo : ""),
      cell: (row) => {
        const validity = mycaValidity(row);
        const issuance = row.status === "issued_recorded" ? row.issuance : undefined;

        return issuance ? (
          <div className="space-y-1 whitespace-nowrap">
            <p className="text-xs text-slate-600">
              {formatDate(issuance.validFrom)} – {formatDate(issuance.validTo)}
            </p>
            <StatusBadge label={validity.label} tone={validity.tone} />
          </div>
        ) : (
          <span className="whitespace-nowrap text-xs text-slate-400">{validity.label}</span>
        );
      },
    },
    { key: "status", header: "Status", sortValue: (row) => row.status, cell: (row) => <WorkflowStatusBadge workflow={mycaWorkflow} status={row.status} /> },
  ];

  const filters: TableFilter<MycaRequest>[] = [
    { key: "status", label: "Status", options: Object.entries(mycaWorkflow.states).map(([value, state]) => ({ value, label: state.label })), predicate: (row, value) => row.status === value },
    { key: "office", label: "Office", options: officeOptions, predicate: (row, value) => row.officeId === value },
    { key: "year", label: "Fiscal year", options: yearOptions, predicate: (row, value) => Number(value) >= row.startFiscalYear && Number(value) <= row.endFiscalYear },
    {
      key: "validity",
      label: "Validity",
      options: [
        { value: "valid", label: "Valid" },
        { value: "expiring", label: `Expiring within ${MYCA_EXPIRY_WARNING_DAYS} days` },
        { value: "expired", label: "Expired" },
        { value: "not_yet_valid", label: "Not yet in effect" },
        { value: "not_issued", label: "Not yet issued" },
      ],
      predicate: (row, value) => mycaValidity(row).state === value,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="MYCA Requests"
        description="Multi-Year Contract Authority for contracts implemented and paid over more than one fiscal year — from the proponent's request and endorsement to the authority DBM issued, as recorded by the Budget Section."
        breadcrumbs={[{ label: "Dashboard", href: routes.dashboard }, { label: "BAC & MYCA" }, { label: "MYCA Requests" }]}
        actions={
          can("myca.request.create") ? (
            <Button icon={FilePlus2} onClick={() => setCreating(true)}>
              New MYCA request
            </Button>
          ) : undefined
        }
      />

      {can("myca.request.endorse") && submitted.length > 0 ? (
        <Alert tone="warning" title={`${submitted.length} MYCA ${plural(submitted.length, "request")} awaiting your endorsement`}>
          <RequestLinks requests={submitted} />
        </Alert>
      ) : null}

      {can("myca.record.manage") && endorsed.length > 0 ? (
        <Alert tone="info" icon={Hourglass} title={`${endorsed.length} endorsed ${plural(endorsed.length, "request")} awaiting the DBM-issued MYCA`} action={<MockBadge>Recorded by staff</MockBadge>}>
          When the certified copy arrives, open the request and enter its reference, yearly amounts and validity: <RequestLinks requests={endorsed} />
        </Alert>
      ) : null}

      {can("myca.request.create") && returned.length > 0 ? (
        <Alert tone="warning" title={`${returned.length} ${plural(returned.length, "request")} returned for correction`}>
          Correct the request and submit it again: <RequestLinks requests={returned} />
        </Alert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="For endorsement" value={submitted.length} icon={Send} tone="info" hint="Awaiting the division head" />
        <StatCard label="Awaiting DBM issuance" value={endorsed.length} icon={Hourglass} tone="brand" hint="Endorsed; authority not yet recorded" />
        <StatCard label="Authorities recorded" value={recorded.length} icon={ShieldCheck} tone="success" hint={`${formatMoneyCompact(authorised)} authorised`} />
        <StatCard label="In preparation" value={inPreparation.length} icon={FilePen} tone="neutral" hint={`${returned.length} returned for correction`} />
      </div>

      <DataTable
        rows={visible}
        columns={columns}
        rowKey={(row) => row.id}
        rowHref={(row) => routes.mycaRequest(row.id)}
        searchText={(row) =>
          `${row.number} ${row.title} ${row.category} ${row.requestedByName} ${row.proposalRef ?? ""} ${activityRef(row) ?? ""} ${row.issuance?.reference ?? ""} ${officeName(row.officeId)}`
        }
        searchPlaceholder="Search number, title, proposal or MYCA reference…"
        filters={filters}
        initialSort={{ key: "number", direction: "desc" }}
        emptyTitle="No MYCA requests yet"
        emptyDescription="A MYCA request is filed when a contract runs over more than one fiscal year and is charged to the appropriations of each year."
        emptyAction={
          can("myca.request.create") ? (
            <Button icon={FilePlus2} onClick={() => setCreating(true)}>
              New MYCA request
            </Button>
          ) : undefined
        }
        caption="MYCA requests"
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <MycaApplicabilityCard />
        <ProcessCard />
      </div>

      <MycaFormModal
        open={creating}
        onClose={() => setCreating(false)}
        onSaved={(id) => {
          setCreating(false);
          router.push(routes.mycaRequest(id));
        }}
      />
    </div>
  );
}

export default function MycaRequestsPage() {
  return (
    <RequirePermission anyOf={["myca.request.view", "myca.request.create", "myca.request.endorse", "myca.record.manage"]}>
      <MycaContent />
    </RequirePermission>
  );
}
