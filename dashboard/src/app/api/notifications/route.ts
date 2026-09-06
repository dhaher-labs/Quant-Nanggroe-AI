import { NextRequest, NextResponse } from "next/server";
import { readFileSync, existsSync } from "fs";
import { join } from "path";

export const dynamic = "force-dynamic";

interface Notification {
  id: string;
  type: "trade" | "signal" | "alert" | "system";
  symbol?: string;
  timeframe?: string;
  message: string;
  signal?: string;
  confidence?: number;
  traded?: boolean;
  timestamp: string;
}

interface Stats {
  total: number;
  trades: number;
  signals: number;
  alerts: number;
  system: number;
  last_hour: number;
  last_24h: number;
}

export async function GET(_request: NextRequest) {
  const file = join(process.cwd(), "..", "data", "notifications.json");
  const empty = { notifications: [] as Notification[], stats: { total: 0, trades: 0, signals: 0, alerts: 0, system: 0, last_hour: 0, last_24h: 0 } as Stats };

  if (!existsSync(file)) {
    return NextResponse.json(empty);
  }

  let raw: { notifications: Notification[] };
  try {
    raw = JSON.parse(readFileSync(file, "utf-8"));
  } catch {
    return NextResponse.json(empty);
  }

  const notifications = raw.notifications || [];
  const now = Date.now();
  const hour = 60 * 60 * 1000;
  const day = 24 * hour;
  const stats: Stats = {
    total: notifications.length,
    trades: notifications.filter((n) => n.type === "trade").length,
    signals: notifications.filter((n) => n.type === "signal").length,
    alerts: notifications.filter((n) => n.type === "alert").length,
    system: notifications.filter((n) => n.type === "system").length,
    last_hour: notifications.filter((n) => now - new Date(n.timestamp).getTime() <= hour).length,
    last_24h: notifications.filter((n) => now - new Date(n.timestamp).getTime() <= day).length,
  };

  return NextResponse.json({ notifications, stats });
}
