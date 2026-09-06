import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const API_BASE = process.env.QNA_API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
const ADMIN_KEY = process.env.QNAI_API_KEY || process.env.QNA_ADMIN_API_KEY || "";

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams.toString();
  const target = `${API_BASE}/api/trading/history${sp ? "?" + sp : ""}`;
  try {
    const r = await fetch(target, {
      headers: { Authorization: `ApiKey ${ADMIN_KEY}` },
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    const body = await r.json().catch(() => ({}));
    return NextResponse.json(body, { status: r.status });
  } catch (e) {
    return NextResponse.json(
      { events: [], stats: null, pagination: { page: 1, limit: 50, total: 0, pages: 0 }, error: String(e) },
      { status: 200 },
    );
  }
}
