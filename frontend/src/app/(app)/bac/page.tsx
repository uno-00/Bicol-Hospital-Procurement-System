import { redirect } from "next/navigation";
import { routes } from "@/config/routes";

/** /bac has no screen of its own; open the committees page. */
export default function BacIndexPage() {
  redirect(routes.bacCommittees);
}
