import { NextRequest, NextResponse } from "next/server";
const BACKEND = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
const API_KEY = process.env.QNAI_API_KEY || process.env.QNA_ADMIN_API_KEY || "";

export async function GET(request: NextRequest) {
  const target = `${BACKEND}/api/portfolio/summary${new URL(request.url).search}`;
  try {
    const r = await fetch(target, {
      headers: API_KEY ? { "Authorization": `ApiKey ${API_KEY}` } : {},
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    const data = await r.json().catch(() => ({}));
    return NextResponse.json(data, { status: r.status });
  } catch (e) {
    return NextResponse.json({ error: "proxy_failed", detail: e instanceof Error ? e.message : "unknown" }, { status: 502 });
  }
}

export async function PUT(request: NextRequest) {
  const target = `${BACKEND}/api/portfolio/summary${new URL(request.url).search}`;
  const body = await request.text().catch(() => undefined);
  const headers = { "Content-Type": "application/json", ...(API_KEY ? { "Authorization": `ApiKey ${API_KEY}` } : {}) };
  try {
    const r = await fetch(target, { method: "PUT", headers, body, signal: AbortSignal.timeout(15000) });
    const data = await r.json().catch(() => ({}));
    return NextResponse.json(data, { status: r.status });
  } catch (e) {
    return NextResponse.json({ error: "proxy_failed" }, { status: 502 });
  }
}
