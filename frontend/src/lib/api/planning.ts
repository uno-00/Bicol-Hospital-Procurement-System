import { apiFetch } from "@/lib/api/client";

export type BudgetCall = {
  id: string;
  fiscal_year: number;
  title: string;
  instructions: string | null;
  status: string;
  opens_at: string | null;
  closes_at: string | null;
  record_version: number;
};

export type WorkflowAction = {
  code: string;
  from_state: string;
  to_state: string;
  permission: string;
  permitted: boolean;
  blocked_reasons: string[];
};

export type PlanningSection = {
  id: number;
  section_type: string;
  status: string;
  content: Record<string, unknown> | null;
  record_version: number;
  document_artifact_id: string | null;
};

export type ProjectProposal = {
  id: string;
  business_number: string;
  budget_call_id: string;
  office_id: number;
  structure_type: string;
  title: string;
  objective: string | null;
  total_estimated_amount: string;
  currency: string;
  requires_myca: boolean;
  target_implementation_year: number | null;
  record_version: number;
  planning_sections: PlanningSection[];
  submission_readiness: {
    is_complete: boolean;
    missing_items: string[];
  };
  workflow: {
    instance_id: string;
    current_state: string;
    record_version: number;
    permitted_actions: WorkflowAction[];
  };
};

export type IndicativePpmp = {
  id: string;
  budget_call_id: string;
  office_id: number;
  office_name: string | null;
  scope: string;
  status: string;
  record_version: number;
  items: Array<{
    id: string;
    line_number: number;
    description: string;
    amount: string;
    project_proposal_id: string;
    project_proposal_business_number: string | null;
  }>;
  totals: { item_count: number; amount: number };
};

export type Bp202WfpPackage = {
  id: string;
  budget_call_id: string;
  source_ppmp_version_id: string;
  status: string;
  bp202_lines: Array<{
    id: string;
    line_number: number;
    description: string;
    amount: string;
    project_proposal_business_number: string | null;
  }>;
  wfp_lines: Array<{
    id: string;
    line_number: number;
    fiscal_year: number;
    description: string;
    amount: string;
    project_proposal_business_number: string | null;
  }>;
  totals: { bp202_amount: number; wfp_amount: number };
};

export const planningApi = {
  listBudgetCalls: () => apiFetch<BudgetCall[]>("/planning/budget-calls"),

  getBudgetCall: (id: string) =>
    apiFetch<BudgetCall>(`/planning/budget-calls/${id}`),

  createBudgetCall: (payload: {
    fiscal_year: number;
    title: string;
    instructions?: string;
  }) =>
    apiFetch<BudgetCall>("/planning/budget-calls", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  openBudgetCall: (id: string, recordVersion: number) =>
    apiFetch<BudgetCall>(`/planning/budget-calls/${id}/open`, {
      method: "POST",
      headers: { "If-Match": `"${recordVersion}"` },
    }),

  closeBudgetCall: (id: string, recordVersion: number) =>
    apiFetch<BudgetCall>(`/planning/budget-calls/${id}/close`, {
      method: "POST",
      headers: { "If-Match": `"${recordVersion}"` },
    }),

  createProposal: (payload: Record<string, unknown>) =>
    apiFetch<ProjectProposal>("/planning/proposals", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getProposal: (id: string) =>
    apiFetch<ProjectProposal>(`/planning/proposals/${id}`),

  transitionProposal: (
    id: string,
    transition: string,
    workflowVersion: number,
    reason?: string,
  ) =>
    apiFetch<ProjectProposal>(`/planning/proposals/${id}/transitions/${transition}`, {
      method: "POST",
      headers: { "If-Match": `"${workflowVersion}"` },
      body: JSON.stringify(reason ? { reason } : {}),
    }),

  updateSection: (
    proposalId: string,
    sectionType: string,
    content: Record<string, unknown>,
    recordVersion: number,
  ) =>
    apiFetch<PlanningSection>(
      `/planning/proposals/${proposalId}/sections/${sectionType}`,
      {
        method: "PATCH",
        headers: { "If-Match": `"${recordVersion}"` },
        body: JSON.stringify({ content }),
      },
    ),

  listPpmp: (budgetCallId: string) =>
    apiFetch<IndicativePpmp[]>(
      `/planning/budget-calls/${budgetCallId}/indicative-ppmp`,
    ),

  createPpmp: (payload: {
    budget_call_id: string;
    scope: "division" | "agency";
    office_id?: number;
  }) =>
    apiFetch<IndicativePpmp>("/planning/indicative-ppmp", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  consolidatePpmp: (ppmpId: string, recordVersion: number) =>
    apiFetch<IndicativePpmp>(`/planning/indicative-ppmp/${ppmpId}/consolidate`, {
      method: "POST",
      headers: { "If-Match": `"${recordVersion}"` },
    }),

  getBp202Wfp: (budgetCallId: string) =>
    apiFetch<Bp202WfpPackage | null>(
      `/planning/budget-calls/${budgetCallId}/bp202-wfp`,
    ),

  generateBp202Wfp: (budgetCallId: string) =>
    apiFetch<Bp202WfpPackage>(
      `/planning/budget-calls/${budgetCallId}/bp202-wfp/generate`,
      { method: "POST" },
    ),
};
