# Quant Nanggroe AI — Autonomous Quant Hedge Fund

> **Autonomous Quantitative Hedge Fund — Institutional Grade**
> **Self-Aware · Self-Correct · Self-Evolve · Self-Fine-Tune · Self-Evaluate**
> *"Mesin uang autonomous, jalan tanpa Hermes, optionally assisted."* — Mulky Malikul Dhaher

---

## What Is This?

QNA is a **fully autonomous quantitative hedge fund platform** that runs, evolves, and optimizes itself with zero human intervention. It's not a trading bot — it's a **living financial organism**.

### Core Capabilities

| Capability | Module | Status |
|---|---|---|
| **Self-Aware** | `engine/autonomous_self_loop.py` | Reflects on every run |
| **Self-Correct** | `engine/agentic/autonomous.py` (SelfCorrection) | Records + resolves errors |
| **Self-Evolve** | `engine/auto_retrain.py` | Walk-forward validated mutations + decay guard |
| **Self-Fine-Tune** | `engine/auto_retrain.py` | Bayesian parameter optimization |
| **Self-Evaluate** | `engine/agentic/strategy_evaluator.py` | Auto-disable bad performers |
| **Auto-Registry** | `engine/registry.py` | Scans entire repo, 212 strategies registered |
| **Candle Scheduler** | `engine/candle_scheduler.py` | Real-time M15/H1/H4/D1 candle-close watcher |
| **Committee Voting** | `engine/agentic/committee/` | 5 specialist agents per pair + RiskAgent VETO |
| **Causal Engine** | `engine/causal_engine.py` | COT, SMT, macro weather, DCC correlations |
| **Trade Journal** | `engine/journal_sync.py` | MT5 deal sync → SQLite → evaluator feedback loop |

---

## Quick Start

### 1. Install
```bash
git clone https://codeberg.org/Dhaher-Labs/Quant-Nanggroe-AI
cd Quant-Nanggroe-AI
uv sync
```

### 2. Configure
```bash
cp .env.example .env
# Required: QNAI_JWT_SECRET, QNA_ADMIN_API_KEY, MT5_LOGIN, MT5_PASSWORD, MT5_SERVER
```

### 3. Run — Completeness Finishing (TUI + Tray + Launcher)

```bash
launch.bat api            # FastAPI :8000  (/min detached, log backend.log)
launch.bat dashboard      # Next.js :3000  (/min detached, build guard, auto-open http://localhost:3000)
launch.bat all            # 4-in-1: backend+dashboard+tray+browser (WIB)
launch.bat daemon         # CandleScheduler daemon WIB (launch.bat:50, --verbose DEBUG)
launch.bat test [args]    # pytest (launch.bat:81)
launch.bat status         # Health check WIB + MT5 BAL (launch.bat:92)
launch.bat weekly-reset   # Manual weekly PnL reset WIB (launch.bat:103)
launch.bat logs           # Tail logs realtime color (launch.bat:110)
launch.bat monitor        # Verbose monitor realtime WIB (launch.bat:117)
launch.bat verbose        # Daemon DEBUG verbose foreground (launch.bat:123)
python qna.py daemon      # Full autonomous daemon (CandleScheduler + agents, PID data/daemons/qna_daemon.pid)
python qna.py api         # FastAPI :8000  (PYTHONPATH="" sanitized)
python qna.py tui         # NEW: Terminal UI — live pipeline, health, logs, controls (Rich)
python qna.py status      # Health check (API + MT5 BAL)
python qna_tray.py        # Windows tray — Start/Stop daemon, Status PID, Open Dashboard/API, Quit (pystray)
# Tray wiring: launch.bat :all → qna_tray.py (root first, fallback scripts/), icon hijau/merah 3s refresh
```

### 4. Dashboard (production fallback + env rule)
```bash
cd dashboard && npm run build && npm run start   # production server :3000 (preferred)
# NOTE: `npm run dev` Turbopack compile can hang on slow filesystems — use build+start if dev stalls.
```
`dashboard/.env.local` must have EMPTY `NEXT_PUBLIC_API_URL` (same-origin auth via `src/proxy.ts`).
Absolute backend URL (e.g. `http://localhost:8000`) causes browser 401s — client `api-client.ts:1`
uses same-origin `""`, key injected server-side by `proxy.ts:12-21`.

---

## External Dependencies

All external dependencies are bundled inside `quant_nanggroe/external/`:

| Package | Path | Purpose |
|---------|------|---------|
| **Kronos** | `external/kronos/` | Financial foundation model (AAAI 2026) — OHLCV forecast |
| **MUE-X** | `external/mue_x/` | Evolution engine — 992 evolved strategy genes |
| **hidden-regime** | `external/hidden_regime/` | Regime detection — trend/range/crisis classification |
| **backtesting.py** | `external/backtesting/` | Walk-forward backtest engine |
| **OrderFlowMap** | `external/orderflow_map/` | Orderflow visualization |
| **smart-money-concepts** | `external/smc/` | SMC/ICT indicator library |

These are loaded via relative paths from `quant_nanggroe/` — no hardcoded `E:\` for Kronos/mue_x/hidden_regime. `quant_nanggroe/engine/execution/account_discovery.py:49` still scans `E:\Program Files\MetaTrader 5` to auto-detect the live terminal (functional, documented).

---

## System Architecture — Visual Cara Kerja Keseluruhan QNA (Aktual v8.1.4)

> **SSOT:** `CANONICAL.md` v8.1.4 — BAL $1,445, weekly 0 WIB, probe 0/32, CPCV 207, launch.bat 1

### Diagram Alur Utama (Daemon Live)

```mermaid
flowchart TD
  A["qna.py daemon\n(PID data/daemons/qna_daemon.pid)"] --> B["CandleScheduler\nengine/candle_scheduler.py\n1s _tick_loop"]
  B --> C{"Candle Close?\nM15/H1/H4/D1\n_check_all_closes()"}
  C -->|yes| D["_run_analysis(symbol, tf)\n_fetch_data M15/H1/H4/D1"]
  C -->|no| B
  D --> E["Validate OHLCV\n_validate_ohlcv + _reject_stale\nSTALE-DATA VETO"]
  E -->|stale| Z["Log Hold\nStale veto"]
  E -->|ok| F["Regime Detection\nengine/regime/\nHMM + enhanced_regime"]
  F --> G["Context Gate\nengine/agentic/context_gate.py\nNews ±30min blackout VETO"]
  G -->|blackout| Z
  G -->|pass| H["Signal Aggregation\nengine/execution/signal_aggregator.py\nONE pos/symbol, 0.5% risk\n212 strategies vote"]
  H --> I["CPCV Allocation\nengine/strategy_allocation.py\nWF-gated 9 admitted"]
  I --> J["Committee Vote\nengine/agentic/committee/\n5 agents + RiskAgent VETO"]
  J -->|risk veto| Z
  J --> K["Risk 9-Gate\nengine/risk/manager.py\n+ kill_switch + trailing_stop"]
  K -->|veto| Z
  K --> L["Execution\nengine/execution/manager.py\nguards→kill→risk→duplicate\n→FILL-STATUS gate"]
  L --> M{"Broker Truth\nMT5 ValetaxIntl-Live2\n372044706.vx"}
  M --> N["Journal Sync\nengine/journal_sync.py\nMT5 deals → SQLite"]
  N --> O["Evaluator\nengine/agentic/strategy_evaluator.py\nSharpe/win-rate auto-disable"]
  O --> P["AutoRetrain\nengine/auto_retrain.py\n12h Bayesian + decay guard"]
  P --> Q["Notify\nTelegram + WS\nengine/candle_events.py\n→ dashboard LIVE"]
  Q --> R["Trade History\nengine/trade_history.py\nSQLite unlimited"]
  R --> B
```

### Diagram Deployment (3 Surface)

```mermaid
flowchart LR
  subgraph Host
    D["daemon\nqna.py daemon\nCandleScheduler"]
    API["FastAPI :8000\nqna.py api\n52 routes\nquant_nanggroe/api/"]
    TUI["TUI :terminal\nqna.py tui\nRich/Textual\n(c)ontrol"]
    Tray["Tray :Windows\nqna_tray.py\npystray"]
  end
  subgraph Frontend
    Dash["Dashboard :3000\nNext.js 16 + React 19\n31 pages\nsrc/app/"]
  end
  D <-->|Journal + Events| API
  API <-->|WS /api/ws/stream + REST| Dash
  API <-->|/health + JWT| TUI
  API <-->|/health + PID| Tray
  TUI -.->|subprocess| D
  Tray -.->|subprocess| D
  Dash -->|proxy.ts| API
```

### 15-Stage Pipeline Detail (Sesuai `engine/agentic/autonomous.py:800`, `_fetch_data:1755`)

| # | Stage | File:line (aktual) | Status |
|---|-------|-------------------|--------|
| 1 | Data Fetch | `engine/agentic/autonomous.py:1755` + `candle_scheduler.py` | MT5 500 bars + yfinance fallback, gap flag 91 |
| 2 | OHLCV Validate | `_validate_ohlcv` + `_reject_stale` | HOLD jika NaN/inf/high<low/stale |
| 3 | Regime Detection | `engine/regime/` HMM | bull_trend/bear_trend/ranging 0.35 compat |
| 4 | AIHF Bridge | `engine/agentic/autonomous.py:122` 20 agents | no external signals → fallback |
| 5 | HF Bridge | `hedge_fund.py` 10 providers | hedge_fund vote |
| 6 | Strategy + Genes | `engine/strategies/` 80 + `gene_loader` 0 genes | 212 total |
| 7 | Regime Filter | `RegimeStrategyFilter` | 66/77 compat |
| 8 | Ensemble Voting | `engine/agentic/ensemble.py` | hold→sell 1.00 (contoh EURGBP) |
| 9 | Council Debate | `engine/agentic/council.py` | hold 0% No consensus (contoh) |
| 10 | Committee Vote | `engine/agentic/committee/vote_chamber.py:21` | 0.10 threshold, RiskAgent VETO |
| 11 | Risk 9-Gate | `engine/risk/` + `trailing_stop.py` + `trading_profile.py` | kill_switch inactive, cooldown ready |
| 12 | Final Decider | `engine/agentic/final_decider.py:73` (import `autonomous.py:63`) | kelly 0.25, min 0.6 conf |
| 13 | Execution | `engine/execution/manager.py` | MT5 FOK, retcode 10018 Market closed / 10040 limit |
| 14 | Strategy Logger | `engine/analytics/strategy_logger.py` | 128 logs |
| 15 | PnL Evaluator + Evolve | `engine/auto_retrain.py` + `strategy_evaluator` | self-correct lessons `data/lessons.json` |

> Live evidence 2026-09-09: `health` 590 trades PnL +1649.4 win 17%, `journal_sync` 9 posisi terutama EURGBP.vx/ EURUSD.vx, `api 200 dash 200`.

### Key Modules

| Module | Purpose |
|--------|---------|
| `qna.py` | Entry point (daemon/api/status/backtest) |
| `qna_tray.py` | Windows system tray: daemon control, dashboard links |
| `engine/candle_scheduler.py` | Real-time candle-close multi-TF scheduler |
| `engine/candle_events.py` | Thread->async event bus for WS candle pushes |
| `engine/agentic/autonomous.py` | Autonomous trading pipeline (2596 lines) |
| `engine/agentic/context_gate.py` | High-impact news blackout veto (+-30 min) |
| `engine/agentic/committee/` | 5-agent specialist voting + RiskAgent VETO |
| `engine/agentic/strategy_evaluator.py` | Auto-disable bad performers (Sharpe/winstreak) |
| `engine/execution/manager.py` | Guard pipeline -> kill switch -> risk veto -> fill-status |
| `engine/execution/signal_aggregator.py` | ONE position per symbol, fixed 0.5% risk |
| `engine/risk/` | 9-checkpoint risk gate, trailing stop, trading profiles |
| `engine/trade_history.py` | SQLite-backed unlimited trade history |
| `engine/journal_sync.py` | MT5 deal sync -> trade journal -> evaluator feedback |
| `engine/strategy_allocation.py` | CPCV per-symbol admission (fail-open unvalidated, fail-closed proven-bad) |
| `engine/auto_retrain.py` | Autonomous Bayesian re-tune loop + decay guard |
| `engine/causal_engine.py` | COT, SMT, macro weather, DCC, regime detection |
| `engine/data_pipeline.py` | Finnhub news, CFTC COT, sentiment cache |
| `engine/smc/` | Native SMC: OrderBlock/FVG/BOS/Sweep |

---

## Dashboard — Visual Lengkap (Aktual 31 Pages)

Next.js 16.2.9 + React 19 + Tailwind 4 + Zustand 5 + Recharts 3 + lightweight-charts 5. **31 pages**, 11 API routes, proxied to FastAPI :8000 via `src/proxy.ts` (ApiKey server-only, `NEXT_PUBLIC_API_URL=""`). **High-end design** (Ethereal Glass + Asymmetrical Bento, Geist, OLED #050505, mesh orbs, `backdrop-blur-2xl`, `rounded-[2rem]` double-bezel, fluid island, `cubic-bezier(0.32,0.72,0,1)`).

### Visual Cara Kerja via Dashboard (Live Wiring)

```mermaid
flowchart LR
  subgraph Dashboard [:3000]
    P["/pipeline\n15-stage live\nPipelineCard hoisted\nicon guard Activity"]
    D["/data-pipeline\nCOT/SMT/MSI/Thesis\ncausalApi + yields ?? {}"]
    R["/risk\n9-gate + VaR/CVaR\nportfolioApi snake→camel"]
    S["/strategies\nBatch /performance\n60→180/min limiter"]
    M["/market\nlightweight-charts v5\nEURUSD default FX"]
    O["/orderflow\nOrderFlowMap\n503 quiet FX no depth"]
  end
  P <-->|/api/pipeline/status| API
  D <-->|/api/causal/*| API
  R <-->|/api/portfolio/risk| API
  S <-->|/api/strategies/performance| API
  M <-->|/api/market/candles| MT5
  O <-->|/api/market/orderbook| MT5/Binance
```

Screenshot audit `E:\scratchpad\pw\shot-*.png` + sweep `failurls.cjs` 31/31 → 29 clean, 2×503 `orderbook EURUSD` expected (FX no L2, Binance 000 — `OrderFlowMap.tsx:59` 503 quiet, no retry loop).

### Kontrol

- WS: `src/lib/websocket.ts` JWT `?token=` → `/api/ws/stream` subscription, `CONNECTED` badge
- Store: `src/lib/store.ts` → normalizers `api-client.ts` boundary only (tidak di page)
- Build: `npm run build` 24.6s 103 pages, serve `npm run start` (dev hang guard `launch.bat:70` BUILD_ID)

| Page | Purpose |
|------|---------|
| `/` | Main dashboard |
| `/trading` | Live trading view |
| `/trading/history` | Unlimited trade history (xlsx/pdf/docx export) |
| `/candle-monitor` | Real-time candle close events (WS LIVE) |
| `/committee` | Per-pair agent voting + risk veto + debate |
| `/evaluator` | Strategy evaluator + pipeline health + auto-disable |
| `/data-pipeline` | Causal engine, COT, SMT, macro weather |
| `/strategies` | Strategy management |
| `/risk` | Risk management |
| `/orderflow` | Live order book (Binance L2 data) |
| `/config` | Configuration center |
| `/export` | Data export |
| `/autonomous` | Autonomous pipeline status |
| `/memory` | Agent memory + knowledge graph |
| `/portfolio` | Portfolio overview |
| `/evolution` | Strategy evolution status |
| `/vector` | **Vector arbitrage 6 modul live** (currency graph, R_ij matrix, tri-arb, manifold, euclidean mispricing σ 0.05√2, grid executor) |
| `/settings` | **Risk fully configurable** — 9 global fields + per-symbol + per-strategy + per-regime overrides |

---

## Tests

```bash
# Core regression (21 tests)
set PYTHONPATH= && python -m pytest tests/test_engine/test_strategy_allocation.py tests/test_risk/test_trailing_stop_gate7.py tests/test_engine/test_signal_aggregator.py -q

# Dashboard build
cd dashboard && npx next build

# Lint
ruff check .

# Type check
mypy quant_nanggroe/ --ignore-missing-imports
```

---

## Project Structure

```
Quant-Nanggroe-AI/
├── qna.py                    # Entry point (daemon/api/status/backtest)
├── quant_nanggroe/           # Core Python package (800+ files)
│   ├── engine/               # Trading engine
│   │   ├── agentic/          # Autonomous pipeline + committee + evaluator
│   │   ├── candle_scheduler.py  # Real-time scheduler
│   │   ├── trade_history.py  # SQLite trade history
│   │   ├── journal_sync.py   # MT5 deal sync -> journal -> evaluator
│   │   ├── risk/             # Risk management (9 gates + kill switch)
│   │   ├── execution/        # Order execution + signal aggregation
│   │   ├── analytics/        # Performance analytics + scorecard
│   │   ├── causal_engine.py  # COT/SMT/macro/regime
│   │   ├── auto_retrain.py   # Bayesian re-tune + decay guard
│   │   └── smc/              # Smart Money Concepts
│   ├── api/                  # FastAPI backend (52 routes)
│   └── connectors/           # MT5 broker
├── dashboard/                # Next.js 16 dashboard (39 pages)
│   └── src/app/              # Pages + API routes
├── tests/                    # 228 test files
├── CANONICAL.md              # Single Source of Truth
├── CHANGELOG.md              # Version history
└── config/                   # Configuration files
```

---

## TODO — Road to 100/100 Institutional Grade (Audit > Research > Implementation)

> **Current:** 85/100 `quant_nanggroe/QNA_READINESS_GRADE.md:155` — READY FOR PAPER/LIVE MT5, 15 poin ke 100 adalah *hard institutional* bukan fitur kosmetik.
> **Principle:** Hermes `research` > `think` > `plan` > `act` > `verify` — setiap baris punya `file:line` bukti, bukan klaim.

### Audited Gaps (honest)

| # | Gap | Bukti (file:line) | Dampak |
|---|-----|-------------------|--------|
| 1 | **Tick DB hilang** — 1s `_tick_loop` tanpa store | `engine/candle_scheduler.py:1s` + no TimescaleDB | Tidak bisa replay, TCA, slippage audit |
| 2 | **Single feed MT5** — no redundant | `engine/candle_scheduler.py` + `connectors/mt5_broker.py` | Feed down = buta |
| 3 | **Walk-forward parsial** — 77 strategi belum WF/CPCV | `engine/strategies/` 212 total, hanya 9 admitted | Overfit risk |
| 4 | **Cost model 0** — fee/slip/impact tidak dimodel | `engine/backtest/` tanpa commission ladder | PnL backtest ≠ live |
| 5 | **VaR/CVaR 0** — `daily_returns` tidak pernah ada | `api/routes/portfolio.py:246` `status.get("daily_returns",[])` → selalu 0 | Risk panel mock |
| 6 | **Single posisi/symbol** — no portfolio opt | `engine/execution/signal_aggregator.py:ONE` | Tidak bisa risk-parity/HRP |
| 7 | **No smart order** — MARKET only, no TWAP/VWAP | `engine/execution/manager.py` + `submit_order` MARKET | Slippage tak terkontrol |
| 8 | **No stress test** — hanya 9-gate statis | `engine/risk/manager.py:9-checkpoint` | Black swan blind |
| 9 | **Observability tipis** — log file doang | `qna.py` logging basic, no Prometheus/Jaeger | MTTR lama |
| 10 | **No HA/DR** — single host, no failover | `launch.bat` single, no K8s | Host mati = fund mati |
| 11 | **Audit log mutabel** — SQLite biasa | `engine/trade_history.py` SQLite | Tidak WORM, compliance gagal |
| 12 | **Model registry 0** — no MLflow/feature store | `engine/ml/` tanpa registry | Drift tak terdeteksi |

### Implementation TODO (15 poin → 100)

#### FASE-0: Data Foundation (3 poin) — `hermes: research`
- [ ] **T1 — Tick Store** `engine/data/tick_store.py` TimescaleDB hypertable `ticks(time, symbol, bid, ask)` + `engine/candle_scheduler.py:1s` tulis tiap tick, retention 90d, replay API `GET /api/data/ticks?symbol=EURUSD&from=&to=`
- [ ] **T2 — Redundant Feed** `engine/data/feed_router.py` MT5 primary + `Dukascopy` + `Polygon` fallback, health vote, reconcile `bid/ask` diff >5 pip → alert, config `QNA_FEED_PRIMARY=mt5`
- [ ] **T3 — Data Quality** `engine/data/quality.py` point-in-time, corporate actions, `high>=low`, `spread` anomaly, `stale >4*TF` veto + Prometheus `qna_data_staleness_seconds`

#### FASE-1: Research Rigor (4 poin) — `hermes: audit`
- [ ] **T4 — Purge/Embargo Backtest** `engine/backtest/engine.py` walk-forward dengan `embargo 1%` + `purge` overlap, `CPCV 12-fold (de Prado)` sudah ada `engine/candle_scheduler.py:CPCV 207` → expand ke 9 admitted → all 212
- [ ] **T5 — Deflated Sharpe + PBO** `engine/analytics/deflated_sharpe.py` hitung `DSR` dan `Probabilistic Backtest Overfitting`, gate: `DSR>0.95` baru LIVE
- [ ] **T6 — Transaction Cost Ladder** `engine/backtest/cost.py` fee `Valetax 0.3 pip` + `slippage = 0.1*ATR` + `impact = 0.05*sqrt(size/ADV)`, inject ke `engine/backtest/` agar backtest PnL = live PnL
- [ ] **T7 — Feature Store + Alpha Factory** `engine/ml/feature_store.py` (Feast) + `engine/ml/alpha_factory.py` 100+ alpha di-IC/IR test, register ke `engine/strategies/` via `@StrategyRegistry.register`

#### FASE-2: Execution & Portfolio (3 poin) — `hermes: quant-engineering`
- [ ] **T8 — Smart Order** `engine/execution/algos.py` `TWAP/VWAP/IS` + `engine/execution/manager.py:submit_order` routing `latency <10ms` FIX, TCA `engine/analytics/tca.py` slippage vs arrival
- [ ] **T9 — Portfolio Optimizer** `engine/portfolio/optimizer.py` `HRP`/`Black-Litterman` dengan `max 30% sector`, `turnover <20%`, `engine/execution/signal_aggregator.py` → `optimizer` bukan `ONE` fixed
- [ ] **T10 — Risk Intraday** `engine/risk/intraday.py` real-time `VaR` full reval 1-min, `engine/risk/stress.py` `2008/2020/2023` scenario + `margin_level <200 → VETO` live dari `account_info().margin_level`

#### FASE-3: Infra & Compliance (5 poin) — `hermes: devops + security`
- [ ] **T11 — HA + DR** `deploy/k8s/` 3 replicas, `qna.py daemon` leader election, `data/daemons/qna_daemon.pid` → etcd, RTO <1h, daily snapshot `paper_state/` → S3 WORM
- [ ] **T12 — Observability** `quant_nanggroe/engine/observability.py:1` expand → `Prometheus` `qna_*` + `Grafana` 5 dashboards + `Jaeger` trace `pipeline.run()` span per stage, alert `kill_switch_active` → Telegram
- [ ] **T13 — Immutable Audit** `engine/trade_history.py` → `WORM` append-only (S3 Object Lock) + `quant_nanggroe/api/routes/trading.py` `GET /trades` hash chain, MiFID II `engine/compliance/mifid.py` report
- [ ] **T14 — CI/CD Blue-Green** `.github/workflows/ci.yml` → `build → backtest gate (DSR>0.95) → paper 30d → live 10% → 100%`, `launch.bat` → `helm upgrade --atomic`
- [ ] **T15 — Chaos + Model Registry** `engine/chaos/` kill MT5/feed/latency 200ms + `engine/ml/registry.py` `MLflow` `drift >2σ` → auto-rollback, `engine/ml/explain.py` SHAP per trade

> **Verifikasi 100:** `pytest tests/ --cov --cov-fail-under=90` + `mypy --strict` + `ruff` + `gitleaks` + `k6` load 1k req/s + `chaos` 24h + `DSR live 90d >0` — semua hijau baru 100.

---

## Security

- **Fail-closed JWT**: Refuses boot if secret is weak/default
- **REAL-ONLY mode**: No paper trading by default (QNA_ALLOW_PAPER=1 required)
- **Kill switch**: C5 cross-process shared state (L1 auto-expire, L2/L3 manual reset)
- **API key auth**: All routes protected
- **Rate limiting**: 60 req/min per IP
- **CPCV allocation**: Fail-open for unvalidated strategies, fail-closed for proven-bad

---

## Documentation

- `CANONICAL.md` — Single Source of Truth
- `CHANGELOG.md` — Version history
- `AGENTS.md` — Agent configuration
- `CLAUDE.md` — Claude Code configuration

---

**Status:** LIVE on MT5 — CANONICAL v8.0.22 | **Broker:** ValetaxIntl-Live2 (login 372044706 QNA, BAL $1,445) | **Account:** QNA | **Weekly:** 0 WIB | **Probe:** 0/32 | **CPCV:** 207 | **Launcher:** `launch.bat` (single, WIB) | **Risk:** `config/risk_config.json` (fully configurable via UI, per-symbol/per-strategy/per-regime) | **Vector:** 6 modul live | **Whole QNA follows per-symbol config** — see `CANONICAL.md` SSOT

---

> **SSOT:** `CANONICAL.md` v8.1.4 — BAL $1,445, weekly 0 WIB, probe 0/32, CPCV 207, launch.bat 1, manager.py WIB

---

> **SSOT:** `CANONICAL.md` v8.1.4 — BAL $1,445, weekly 0 WIB, probe 0/32, CPCV 207, vector 6 modul live, risk per-symbol
