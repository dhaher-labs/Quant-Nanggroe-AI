import { NextResponse } from "next/server";

// ponytail: proxy live backend registry. Previous execSync(python3) broke on
// Windows (python3 = Store stub) and duplicated backend logic.
const BACKEND = process.env.QNA_API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
const API_KEY = process.env.QNAI_API_KEY || process.env.QNA_ADMIN_API_KEY || "";

/**
 * GET /api/backtest/strategies
 * Returns ALL real QNA strategies from the backend StrategyRegistry.
 */
export async function GET() {
  try {
    const r = await fetch(`${BACKEND}/api/backtest/strategies`, {
      headers: API_KEY ? { Authorization: `ApiKey ${API_KEY}` } : {},
      cache: "no-store",
      signal: AbortSignal.timeout(30000),
    });
    const data = await r.json().catch(() => []);
    return NextResponse.json(data, { status: r.status });
  } catch (e) {
    return NextResponse.json(
      { error: "Failed to load strategies", detail: e instanceof Error ? e.message : "unknown" },
      { status: 502 },
    );
  }
}
