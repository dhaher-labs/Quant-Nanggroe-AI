import { NextResponse } from "next/server";

// ponytail: proxy to backend JWT issuer. Backend /api/ws/stream only
// accepts real JWT (?token=); raw API key gets 4001 disconnect loop.
const BACKEND = process.env.QNA_API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
const API_KEY = process.env.QNAI_API_KEY || process.env.QNA_ADMIN_API_KEY || "";

async function issue() {
  const r = await fetch(`${BACKEND}/api/auth/token`, {
    method: "POST",
    headers: { Authorization: `ApiKey ${API_KEY}` },
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  const body = await r.json().catch(() => ({}));
  return NextResponse.json(body, { status: r.status });
}

export async function GET() {
  return issue();
}

export async function POST() {
  return issue();
}
