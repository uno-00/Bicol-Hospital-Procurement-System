import { seedHash } from "@/mock/modules/suppliers/hash";

/**
 * SHA-256 of the text as lowercase hex. Falls back to a deterministic digest
 * where Web Crypto is unavailable (for example, a non-secure origin).
 * Call from event handlers only.
 */
export async function sha256Hex(text: string): Promise<string> {
  try {
    if (typeof crypto !== "undefined" && crypto.subtle) {
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));

      return Array.from(new Uint8Array(digest))
        .map((byte) => byte.toString(16).padStart(2, "0"))
        .join("");
    }
  } catch {
    // Fall back to the deterministic digest below.
  }

  return seedHash(text);
}
