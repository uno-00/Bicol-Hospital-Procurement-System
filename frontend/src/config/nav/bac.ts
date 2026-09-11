import { CalendarCheck, CalendarClock, Stamp, Users } from "lucide-react";
import { routes } from "@/config/routes";
import type { NavSection } from "./types";

/** Owned by the BAC & MYCA module. */
export const bacNav: NavSection = {
  id: "bac",
  label: "BAC & MYCA",
  order: 70,
  items: [
    { href: routes.bacCommittees, label: "Committees & TWG", icon: Users, anyPermission: ["bac.committee.view", "bac.twg.assign", "bac.activity.view"] },
    { href: routes.bacMeetings, label: "Meetings & Minutes", icon: CalendarCheck, anyPermission: ["bac.activity.view"] },
    { href: routes.bacResolutions, label: "Resolutions", icon: Stamp, anyPermission: ["bac.activity.view", "bac.resolution.draft", "bac.resolution.approve"] },
    { href: routes.myca, label: "MYCA Requests", icon: CalendarClock, anyPermission: ["myca.request.view"] },
  ],
};
