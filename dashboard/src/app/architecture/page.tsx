"use client";

import React from "react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Activity, GitBranch, Shield, Cpu, Database, Radio, Layers } from "lucide-react";

function Mermaid({ code }: { code: string }) {
  return (
    <pre className="text-[11px] leading-relaxed font-mono text-white/70 whitespace-pre-wrap bg-white/[0.04] border border-white/[0.06] rounded-xl p-4 overflow-x-auto">
      {code}
    </pre>
  );
}

const FLOW = `qna.py daemon (PID data/daemons/qna_daemon.pid)
  -> CandleScheduler engine/candle_scheduler.py 1s _tick_loop
    -> _check_all_closes() M15/H1/H4/D1
      -> _run_analysis(symbol,tf) _fetch_data 500 bars
        -> _validate_ohlcv + _reject_stale [STALE VETO]
        -> regime HMM -> context_gate ±30min [NEWS VETO]
        -> signal_aggregator ONE pos/symbol 0.5% + CPCV 9 admitted
        -> committee 5 agents + RiskAgent VETO
        -> risk 9-gate + kill_switch + trailing_stop
        -> execute guards->kill->risk->duplicate->FILL
        -> MT5 ValetaxIntl-Live2 372044706.vx
        -> journal_sync SQLite -> evaluator Sharpe/win
        -> auto_retrain 12h Bayesian -> WS -> dashboard :3000`;

const DEPLOY = `Host: daemon <-> FastAPI :8000 <-> Dashboard :3000
         TUI: qna.py tui (Rich) <-> /health + JWT
         Tray: qna_tray.py pystray <-> PID + /health
         WS: /api/ws/stream ?token= JWT`;

export default function ArchitecturePage() {
  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-white/90 tracking-tight flex items-center gap-2">
            <Layers className="w-5 h-5 text-emerald-400" /> QNA Architecture — Visual Lengkap (Aktual v8.1.4)
          </h1>
          <p className="text-sm text-white/40 mt-1">SSOT CANONICAL.md v8.1.4 — BAL $1,445 · 590 trades · 15-stage pipeline · 31 pages</p>
        </div>
        <Badge variant="success" className="text-[10px]"><Activity className="w-3 h-3 mr-1" />LIVE</Badge>
      </div>

      <Card className="p-5">
        <CardHeader>
          <div>
            <CardTitle>Alur Utama Daemon</CardTitle>
            <CardDescription>Candle close → pipeline → MT5 → journal → evolve (fail-closed tiap veto)</CardDescription>
          </div>
          <GitBranch className="w-4 h-4 text-white/30" />
        </CardHeader>
        <CardContent>
          <Mermaid code={FLOW} />
          <p className="text-[11px] text-white/30 mt-3">Evidence 2026-09-09: EURGBP sell 1.00 3 signals → committee hold 0% No consensus → Profile SL/TP swing → BLOCKED duplicate-position hold (21 pos) → StrategyLogger 10.5%</p>
        </CardContent>
      </Card>

      <Card className="p-5">
        <CardHeader>
          <div>
            <CardTitle>Deployment — 4 Surface</CardTitle>
            <CardDescription>daemon + api :8000 + dashboard :3000 + TUI + tray (semua via launch.bat)</CardDescription>
          </div>
          <Cpu className="w-4 h-4 text-white/30" />
        </CardHeader>
        <CardContent>
          <Mermaid code={DEPLOY} />
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-4">
            {[
              { k: "Daemon", v: "qna.py daemon", d: "CandleScheduler 1s" },
              { k: "API", v: ":8000 FastAPI", d: "52 routes" },
              { k: "Dashboard", v: ":3000 Next.js 16", d: "31 pages" },
              { k: "TUI/Tray", v: "qna.py tui", d: "Rich + pystray" },
            ].map((s) => (
              <div key={s.k} className="rounded-xl bg-white/[0.03] border border-white/[0.06] p-3">
                <p className="text-[10px] uppercase tracking-wider text-white/30">{s.k}</p>
                <p className="text-sm font-medium text-white mt-1">{s.v}</p>
                <p className="text-[11px] text-white/40">{s.d}</p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card className="p-5">
        <CardHeader>
          <div>
            <CardTitle>15-Stage Pipeline (Aktual)</CardTitle>
            <CardDescription>Lihat /pipeline untuk live status per stage + metrics</CardDescription>
          </div>
          <Shield className="w-4 h-4 text-white/30" />
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-2">
            {["Data Fetch","Regime","AIHF 20","HF 10","Strat+Genes","RegimeFilter","Ensemble","Council","Risk 9-gate","FinalDecider","Exec MT5","Logger","PnL Eval","Evolve","Hedge"].map((n,i)=>(
              <span key={n} className="px-2.5 py-1 rounded-lg bg-white/[0.04] border border-white/[0.06] text-[11px] text-white/70">{String(i+1).padStart(2,"0")} {n}</span>
            ))}
          </div>
          <p className="text-[11px] text-white/30 mt-3 flex items-center gap-1.5"><Database className="w-3 h-3" /> Data: MT5 500 bars + yfinance fallback, Validated, Gap 91 flagged · Risk: 9 checkpoints + KillSwitch + Trailing (breakeven +1% → ATR)</p>
          <p className="text-[11px] text-white/30 mt-1 flex items-center gap-1.5"><Radio className="w-3 h-3" /> Efficiency: 15/15 stages, single position/symbol 0.5% fixed, CPCV per-symbol 3-good 6-bad, auto-disable Sharpe&lt;0.5</p>
        </CardContent>
      </Card>
    </div>
  );
}
