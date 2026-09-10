import { NextRequest, NextResponse } from "next/server";

const BACKEND = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
const API_KEY = process.env.QNAI_API_KEY || process.env.QNA_ADMIN_API_KEY || "";

function getTarget(request: NextRequest): string {
  const url = new URL(request.url);
  const parts = url.pathname.split("/").filter(p => p);
  return `${BACKEND}/${parts.join("/")}${url.search}`;
}

export async function GET(request: NextRequest) {
  const target = getTarget(request);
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
