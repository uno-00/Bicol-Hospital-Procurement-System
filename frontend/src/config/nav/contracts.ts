import { Award, FileSignature } from "lucide-react";
import { routes } from "@/config/routes";
import type { NavSection } from "./types";

/** Owned by the Award & Contracts module. */
export const contractsNav: NavSection = {
  id: "contracts",
  label: "Award & Contracts",
  order: 50,
  items: [
    { href: routes.awards, label: "Award Decisions", icon: Award, anyPermission: ["award.decision.view"] },
    { href: routes.contracts, label: "Contracts", icon: FileSignature, anyPermission: ["contract.record.view"] },
  ],
};
