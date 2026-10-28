import { NextResponse } from "next/server";
import { readHash, redis, storeConnection } from "@/lib/shared-store";

/**
 * Storage for the shared BRHMC questions page (public/questions.html): one answer per question,
 * kept in the Redis store connected to this Vercel project. Not part of BPMS itself. Saving needs
 * QUESTIONS_ACCESS_CODE when it is set, otherwise TESTING_ACCESS_CODE when that is set.
 */

export const dynamic = "force-dynamic";

const ANSWERS = "bpms-questions:answers";

const ID = /^[A-Za-z0-9_.:-]{1,40}$/;
const MAX_VALUE_BYTES = 20_000;

function accessCode(): string | undefined {
  return process.env.QUESTIONS_ACCESS_CODE || process.env.TESTING_ACCESS_CODE || undefined;
}

export async function GET() {
  if (!storeConnection()) {
    return NextResponse.json({ configured: false });
  }

  try {
    return NextResponse.json({ configured: true, codeRequired: Boolean(accessCode()), answers: await readHash(ANSWERS) });
  } catch {
    return NextResponse.json({ error: "The answers could not be read." }, { status: 502 });
  }
}

export async function POST(request: Request) {
  if (!storeConnection()) {
    return NextResponse.json({ error: "No store is connected." }, { status: 503 });
  }

  const body = (await request.json().catch(() => null)) as { id?: string; value?: unknown; code?: string } | null;
  const expected = accessCode();

  if (expected && body?.code !== expected) {
    return NextResponse.json({ error: "Wrong access code." }, { status: 403 });
  }

  const value = JSON.stringify(body?.value ?? null);

  if (typeof body?.id !== "string" || !ID.test(body.id) || typeof body.value !== "object" || body.value === null || value.length > MAX_VALUE_BYTES) {
    return NextResponse.json({ error: "Not a valid answer." }, { status: 422 });
  }

  try {
    await redis(["HSET", ANSWERS, body.id, value]);

    return NextResponse.json({ saved: true });
  } catch {
    return NextResponse.json({ error: "The answer could not be saved." }, { status: 502 });
  }
}
