import { routes } from "@/config/routes";
import { defineSource, type MockModule } from "@/mock/module-types";
import { officeName } from "@/mock/people";
import { spineByActivity } from "@/mock/spine";
import { BAC_AUDIT, BAC_COMMITTEES, BAC_MEETINGS, BAC_NOTIFICATIONS, BAC_RESOLUTIONS, MYCA_REQUESTS, TWG_ASSIGNMENTS } from "./data";
import { assignmentHref, committeeTabHref, meetingHref } from "./links";
import { currentVersion } from "./selectors";
import type { BacCommittee, BacMeeting, BacResolution, MycaRequest, TwgAssignment } from "./types";
import { meetingWorkflow, mycaWorkflow, resolutionWorkflow, twgAssignmentWorkflow } from "./workflows";

/**
 * BAC & MYCA: committees, TWG assignments, meetings and minutes, resolutions,
 * MYCA requests (P2.5 + P6). Collections: bacCommittees, twgAssignments,
 * bacMeetings, bacResolutions, mycaRequests.
 */
export const bacModule: MockModule = {
  id: "bac",
  label: "BAC & MYCA",
  seed: {
    collections: {
      bacCommittees: BAC_COMMITTEES,
      twgAssignments: TWG_ASSIGNMENTS,
      bacMeetings: BAC_MEETINGS,
      bacResolutions: BAC_RESOLUTIONS,
      mycaRequests: MYCA_REQUESTS,
    },
    notifications: BAC_NOTIFICATIONS,
    audit: BAC_AUDIT,
  },
  sources: [
    defineSource<BacCommittee>({
      collection: "bacCommittees",
      entityLabel: "Committee",
      moduleLabel: "BAC & MYCA",
      viewPermission: "bac.committee.view",
      title: (record) => record.name,
      reference: (record) => record.code,
      href: (record) => committeeTabHref(record.kind === "bac" ? "bac" : "twg"),
      searchText: (record) => `${record.shortName} ${currentVersion(record).members.map((member) => member.name).join(" ")} Office Order ${currentVersion(record).officeOrderNo}`,
    }),
    defineSource<TwgAssignment>({
      collection: "twgAssignments",
      entityLabel: "TWG assignment",
      moduleLabel: "BAC & MYCA",
      viewPermission: "bac.activity.view",
      workflow: twgAssignmentWorkflow,
      title: (record) => `TWG — ${record.activityTitle}`,
      reference: (record) => record.number,
      href: (record) => assignmentHref(record.id),
      searchText: (record) => `${record.activityRef} ${record.members.map((member) => member.name).join(" ")}`,
    }),
    defineSource<BacMeeting>({
      collection: "bacMeetings",
      entityLabel: "BAC meeting",
      moduleLabel: "BAC & MYCA",
      viewPermission: "bac.activity.view",
      workflow: meetingWorkflow,
      title: (record) => record.title,
      reference: (record) => record.number,
      href: (record) => meetingHref(record.id),
      searchText: (record) => `${record.agenda.join(" ")} ${record.venue} ${record.activityIds.map((id) => spineByActivity(id)?.activityRef ?? "").join(" ")}`,
    }),
    defineSource<BacResolution>({
      collection: "bacResolutions",
      entityLabel: "BAC resolution",
      moduleLabel: "BAC & MYCA",
      viewPermission: "bac.activity.view",
      workflow: resolutionWorkflow,
      title: (record) => record.title,
      reference: (record) => `BAC Resolution No. ${record.seq}`,
      href: (record) => routes.bacResolution(record.id),
      searchText: (record) => `${record.seq} ${record.activityId ? (spineByActivity(record.activityId)?.activityRef ?? "") : ""} ${record.whereas.join(" ")} ${record.resolved.join(" ")}`,
    }),
    defineSource<MycaRequest>({
      collection: "mycaRequests",
      entityLabel: "MYCA request",
      moduleLabel: "BAC & MYCA",
      viewPermission: "myca.request.view",
      workflow: mycaWorkflow,
      title: (record) => record.title,
      reference: (record) => record.number,
      href: (record) => routes.mycaRequest(record.id),
      searchText: (record) =>
        `${record.issuance?.reference ?? ""} ${record.proposalRef ?? ""} ${record.activityId ? (spineByActivity(record.activityId)?.activityRef ?? "") : ""} ${record.requestedByName} ${record.category} ${officeName(record.officeId)} FY ${record.startFiscalYear}-${record.endFiscalYear}`,
    }),
  ],
};
