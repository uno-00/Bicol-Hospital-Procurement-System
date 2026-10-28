/**
 * The Redis store connected to this Vercel project (Upstash, through Vercel Storage), used by the
 * shared team pages in public/ (testing.html, questions.html). Not part of BPMS itself.
 */

export function storeConnection(): { url: string; token: string } | null {
  const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;

  return url && token ? { url, token } : null;
}

export async function redis<T>(args: string[]): Promise<T> {
  const conn = storeConnection();

  if (!conn) {
    throw new Error("No store connected");
  }

  const response = await fetch(conn.url, {
    method: "POST",
    headers: { Authorization: `Bearer ${conn.token}`, "Content-Type": "application/json" },
    body: JSON.stringify(args),
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`Store answered ${response.status}`);
  }

  return ((await response.json()) as { result: T }).result;
}

/** HGETALL answers a flat [field, value, field, value, …] list. */
export async function readHash(key: string): Promise<Record<string, unknown>> {
  const flat = (await redis<string[] | null>(["HGETALL", key])) ?? [];
  const out: Record<string, unknown> = {};

  for (let index = 0; index + 1 < flat.length; index += 2) {
    try {
      out[flat[index]] = JSON.parse(flat[index + 1]);
    } catch {
      // Skip a value that is not JSON.
    }
  }

  return out;
}
