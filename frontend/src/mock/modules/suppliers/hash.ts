/**
 * Deterministic 64-character hexadecimal digest used for sample data
 * (displayed like a SHA-256 value). Not a cryptographic hash.
 */
export function seedHash(input: string): string {
  let carry = 0x811c9dc5;
  let output = "";

  for (let round = 0; round < 8; round += 1) {
    let hash = (carry ^ Math.imul(round + 1, 0x9e3779b1)) >>> 0;

    for (let index = 0; index < input.length; index += 1) {
      hash ^= input.charCodeAt(index);
      hash = Math.imul(hash, 0x01000193) >>> 0;
    }

    hash ^= hash >>> 13;
    hash = Math.imul(hash, 0x5bd1e995) >>> 0;
    hash ^= hash >>> 15;
    output += hash.toString(16).padStart(8, "0");
    carry = hash;
  }

  return output;
}
