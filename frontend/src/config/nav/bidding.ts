import { Gauge, Gavel, LockKeyhole } from "lucide-react";
import { routes } from "@/config/routes";
import type { NavSection } from "./types";

/** Owned by the Bidding module. */
export const biddingNav: NavSection = {
  id: "bidding",
  label: "Bidding & Evaluation",
  order: 40,
  items: [
    { href: routes.bidOpenings, label: "Bid Openings", icon: LockKeyhole, anyPermission: ["bidding.opening.prepare", "bidding.opening.execute", "bidding.submission.view_metadata", "bidding.opportunity.view"] },
    { href: routes.evaluations, label: "Evaluations", icon: Gauge, anyPermission: ["bidding.evaluation.view"] },
    { href: routes.protests, label: "Protests", icon: Gavel, anyPermission: ["bidding.protest.record", "bidding.protest.resolve", "bidding.evaluation.view"] },
  ],
};
