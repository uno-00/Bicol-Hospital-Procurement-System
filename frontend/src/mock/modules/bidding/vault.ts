import { fromCentavos, toCentavos } from "@/lib/decimal";
import type { BidSubmission } from "./types";

/**
 * Stand-in for the encrypted bid vault (docs/07 §8). In the live system the
 * amount is encrypted at submission and the plain `bid_amount` column stays
 * NULL until the quorum-authorised opening decrypts it inside the opening
 * transaction. In the prototype the sealed amounts live here, outside the
 * sample-data store, and are read ONLY by the "Open bids" handler. No screen,
 * report, search index or notification reads this file.
 */
const SEALED_VAULT: Record<string, string> = {
  "bsub-2026-015-01": "11985000.00",
  "bsub-2026-015-03": "11760000.00",
  "bsub-2026-015-04": "12240500.00",
  "bsub-2026-015-05": "12398000.00",
};

/**
 * Releases the sealed amount at the authorised opening. Submissions made
 * through the Supplier Portal in this browser session are not in the vault; a
 * deterministic sample amount (82–98% of the ABC, derived from the receipt
 * hash) stands in for their decrypted value.
 */
export function unsealAmount(submission: Pick<BidSubmission, "id" | "receiptHash">, abc: string): string {
  const stored = SEALED_VAULT[submission.id];

  if (stored) {
    return stored;
  }

  const seed = Number.parseInt(submission.receiptHash.slice(0, 8), 16) || 0;
  const basisPoints = BigInt(8200 + (seed % 1600));
  const hundredPesos = BigInt(10000);
  const raw = (toCentavos(abc) * basisPoints) / BigInt(10000);

  return fromCentavos((raw / hundredPesos) * hundredPesos);
}
