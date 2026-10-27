/** Page-level permission sets (codes from the catalogue — never role names). */
export const BUDGET_CALL_VIEW = ["planning.budget_call.view"];

export const PROPOSAL_VIEW = ["planning.proposal.view"];

export const PROPOSAL_CREATE = ["planning.proposal.create"];

export const PPMP_VIEW = ["planning.ppmp.view"];

export const BP202_VIEW = ["planning.bp202.view", "planning.bp202.generate", "planning.ppmp.consolidate", "planning.dbm_package.prepare", "planning.app.approve"];

export const RANKING_VIEW = ["planning.ranking.view", "planning.selection.view"];

export const APP_VIEW = ["planning.app.view"];

export const DBM_VIEW = ["planning.dbm_package.prepare", "planning.dbm_package.record_submission", "planning.app.approve"];

/** Editing a draft or returned proposal and its planning sections. */
export const SECTION_PERMISSIONS = {
  details: "planning.proposal.update",
  amounts: "planning.proposal.update",
  form: "planning.proposal.update",
  hgdg: "planning.hgdg.manage",
  marketScoping: "planning.market_scoping.manage",
  tor: "planning.tor.manage",
  wfp: "planning.wfp.manage",
} as const;
