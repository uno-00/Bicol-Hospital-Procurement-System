import { NextResponse } from "next/server";
import { readHash, redis, storeConnection } from "@/lib/shared-store";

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

export async function GET() {
  if (!storeConnection()) {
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
  if (!storeConnection()) {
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
