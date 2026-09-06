import { NextRequest, NextResponse } from "next/server";
const API_KEY = process.env.QNAI_API_KEY || process.env.QNA_ADMIN_API_KEY || "";
export async function GET(request: NextRequest) {
  return NextResponse.json({ token: API_KEY, expires_in: 3600, type: "Bearer" });
}
export async function POST(request: NextRequest) {
  return NextResponse.json({ token: API_KEY, expires_in: 3600, type: "Bearer" });
}
