import { NextResponse } from "next/server";

/**
 * Storage for the shared testing page (public/testing.html): test results, defects and testers,
 * kept in the Redis store connected to this Vercel project (Upstash, through Vercel Storage).
 * Not part of BPMS itself. Without a connected store it answers configured: false, and the page
 * keeps results in each browser. When TESTING_ACCESS_CODE is set, saving needs that code.
 */

export const dynamic = "force-dynamic";

const HASHES = { result: "bpms-testing:results", defect: "bpms-testing:defects", tester: "bpms-testing:testers" } as const;
type Kind = keyof typeof HASHES;

const ID = /^[A-Za-z0-9_.:-]{1,80}$/;
const MAX_VALUE_BYTES = 20_000;

function connection(): { url: string; token: string } | null {
  const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;

  return url && token ? { url, token } : null;
}

async function redis<T>(args: string[]): Promise<T> {
  const conn = connection();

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
async function readHash(key: string): Promise<Record<string, unknown>> {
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

export async function GET() {
  if (!connection()) {
    return NextResponse.json({ configured: false });
  }

  try {
    const [results, defects, testers] = await Promise.all([readHash(HASHES.result), readHash(HASHES.defect), readHash(HASHES.tester)]);

    return NextResponse.json({ configured: true, codeRequired: Boolean(process.env.TESTING_ACCESS_CODE), results, defects, testers });
  } catch {
    return NextResponse.json({ error: "The testing store could not be read." }, { status: 502 });
  }
}

export async function POST(request: Request) {
  if (!connection()) {
    return NextResponse.json({ error: "No testing store is connected." }, { status: 503 });
  }

  const body = (await request.json().catch(() => null)) as { kind?: string; id?: string; value?: unknown; code?: string } | null;
  const expected = process.env.TESTING_ACCESS_CODE;

  if (expected && body?.code !== expected) {
    return NextResponse.json({ error: "Wrong access code." }, { status: 403 });
  }

  const kind = body?.kind as Kind | undefined;
  const value = JSON.stringify(body?.value ?? null);

  if (!kind || !(kind in HASHES) || typeof body?.id !== "string" || !ID.test(body.id) || typeof body.value !== "object" || body.value === null || value.length > MAX_VALUE_BYTES) {
    return NextResponse.json({ error: "Not a valid result." }, { status: 422 });
  }

  try {
    await redis(["HSET", HASHES[kind], body.id, value]);

    return NextResponse.json({ saved: true });
  } catch {
    return NextResponse.json({ error: "The testing store could not save." }, { status: 502 });
  }
}
