const API_BASE = process.env.NEXT_PUBLIC_API_URL || "";

// ponytail: API key is now injected server-side by middleware (not NEXT_PUBLIC).
// Never read API keys in client code — they'd be bundled into JS.
function defaultHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return { ...extra };
}

// ── Retry configuration ───────────────────────────────────────────

const RETRY_CONFIG = {
  maxRetries: 3,
  baseDelayMs: 500,
  maxDelayMs: 5000,
  // Status codes that should NOT be retried
  nonRetryableStatuses: [400, 401, 403, 404, 405, 422, 429],
};

// ── Request deduplication ─────────────────────────────────────────

const pendingRequests = new Map<string, Promise<unknown>>();

function getRequestKey(endpoint: string, options: RequestInit = {}): string {
  return `${options.method || "GET"}:${endpoint}:${JSON.stringify(options.body || "")}`;
}

// ── Error class ───────────────────────────────────────────────────

export class ApiError extends Error {
  status: number;
  body: unknown;
  retryable: boolean;

  constructor(message: string, status: number, body: unknown, retryable = false) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.body = body;
    this.retryable = retryable;
  }
}

// ── Delay helper ──────────────────────────────────────────────────

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ── Core API request with retry ───────────────────────────────────

export async function apiRequest<T>(
  endpoint: string,
  options: RequestOptions = {},
): Promise<T> {
  const {
    method = "GET",
    body,
    headers = {},
    signal,
    retries = RETRY_CONFIG.maxRetries,
    deduplicate = true,
  } = options;

  // Check for duplicate in-flight request
  if (deduplicate && method === "GET") {
    const key = getRequestKey(endpoint, { method, body: undefined });
    const existing = pendingRequests.get(key);
    if (existing) return existing as Promise<T>;
  }

  const config: RequestInit = {
    method,
    headers: { "Content-Type": "application/json", ...defaultHeaders(headers) },
    signal,
  };

  if (body) config.body = JSON.stringify(body);

  const execute = async (attempt: number): Promise<T> => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);

    // Combine external signal with timeout
    const combinedSignal = signal
      ? combineAbortSignals(signal, controller.signal)
      : controller.signal;
    config.signal = combinedSignal;

    try {
      const response = await fetch(`${API_BASE}${endpoint}`, config);
      clearTimeout(timeout);

      if (!response.ok) {
        const errorBody = await response.json().catch(() => null);

        // Determine if retryable
        const isRetryable =
          attempt < retries &&
          !RETRY_CONFIG.nonRetryableStatuses.includes(response.status) &&
          response.status >= 500;

        let message: string;
        if (response.status === 429) {
          message = "Rate limited. Please wait...";
        } else if (response.status >= 500) {
          message = `Server error (${response.status}). ${isRetryable ? "Retrying..." : ""}`;
        } else if (response.status === 422) {
          const detail = errorBody?.detail
            ? Array.isArray(errorBody.detail)
              ? errorBody.detail.map((d: { msg?: string }) => d.msg || "").join(", ")
              : errorBody.detail
            : "";
          message = `Validation error: ${detail || response.statusText}`;
        } else {
          message = errorBody?.message || `API Error: ${response.status} ${response.statusText}`;
        }

        if (isRetryable) {
          const backoff = Math.min(
            RETRY_CONFIG.baseDelayMs * Math.pow(2, attempt),
            RETRY_CONFIG.maxDelayMs,
          );
          await delay(backoff);
          return execute(attempt + 1);
        }

        throw new ApiError(message, response.status, errorBody, isRetryable);
      }

      // Handle 204 No Content
      if (response.status === 204) {
        return undefined as T;
      }

      return response.json();
    } catch (error) {
      clearTimeout(timeout);

      if (error instanceof ApiError) throw error;

      // Network error — retry if attempts remain
      if (attempt < retries) {
        const backoff = Math.min(
          RETRY_CONFIG.baseDelayMs * Math.pow(2, attempt),
          RETRY_CONFIG.maxDelayMs,
        );
        await delay(backoff);
        return execute(attempt + 1);
      }

      if (error instanceof DOMException && error.name === "AbortError") {
        throw new ApiError("Request timed out after 30s", 0, null, true);
      }

      throw new ApiError(
        error instanceof Error ? error.message : "Network error",
        0,
        null,
        true,
      );
    }
  };

  const key = getRequestKey(endpoint, { method, body: undefined });
  const promise = execute(0);

  if (deduplicate && method === "GET") {
    pendingRequests.set(key, promise);
    promise.finally(() => pendingRequests.delete(key));
  }

  return promise;
}

// ── Combine two AbortSignals ──────────────────────────────────────

function combineAbortSignals(
  s1: AbortSignal,
  s2: AbortSignal,
): AbortSignal {
  if (s1.aborted || s2.aborted) {
    return s1.aborted ? s1 : s2;
  }

  const controller = new AbortController();
  const abort = () => controller.abort();

  s1.addEventListener("abort", abort, { once: true });
  s2.addEventListener("abort", abort, { once: true });

  return controller.signal;
}

interface RequestOptions {
  method?: string;
  body?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  retries?: number;
  deduplicate?: boolean;
}

// ════════════════════════════════════════════════════════════════════
//  API Endpoints
// ════════════════════════════════════════════════════════════════════

export const agentsApi = {
  run: (req: AgentRunRequest) =>
    apiRequest<AgentRunResponse>("/api/agents/run", { method: "POST", body: req }),
  getStatus: () =>
    apiRequest<AgentStatusResponse>("/api/agents/status"),
  activateKillSwitch: (reason: string) =>
    apiRequest<KillSwitchStatusResponse>("/api/agents/kill-switch/activate", {
      method: "POST",
      body: { reason },
    }),
  resetKillSwitch: () =>
    apiRequest<KillSwitchStatusResponse>("/api/agents/kill-switch/reset", {
      method: "POST",
      body: { confirmation: "CONFIRM_RESET_AFTER_REVIEW" },
    }),
};

export const backtestApi = {
  run: (config: BacktestRunRequest) =>
    apiRequest<{ id: string }>("/api/backtest/run", { method: "POST", body: config }),
  getResult: (id: string) =>
    apiRequest<BacktestResult>(`/api/backtest/result/${id}`),
  getStrategies: () =>
    apiRequest<Strategy[]>("/api/backtest/strategies"),
  getEngines: () =>
    apiRequest<string[]>("/api/backtest/engines"),
  getFactors: () =>
    apiRequest<FactorZoo[]>("/api/backtest/factors"),
  // Walk-Forward endpoints
  runWalkForward: (config: WalkForwardRequest) =>
    apiRequest<WalkForwardResult>("/api/backtest/walk-forward", { method: "POST", body: config }),
  batchWalkForward: (config?: { symbol?: string; period?: string }) =>
    apiRequest<BatchWalkForwardResult>("/api/backtest/walk-forward/batch", { method: "POST", body: config || {} }),
  // ponytail: backend returns {results:[]} not {strategies:[]}; normalize
  walkForwardStatus: async (): Promise<WalkForwardStatus> => {
    const r = await apiRequest<WalkForwardStatus & { results?: WalkForwardStatus["strategies"] }>("/api/backtest/walk-forward/status");
    if (!Array.isArray(r.strategies)) r.strategies = Array.isArray(r.results) ? r.results : [];
    return r;
  },
  // Auto-Tune endpoint
  tune: (config: TuneRequest) =>
    apiRequest<TuneResult>("/api/backtest/tune", { method: "POST", body: config }),
  // Evolution endpoint
  evolutionStatus: () =>
    apiRequest<EvolutionStatus>("/api/backtest/evolution/status"),
};

export const tradingApi = {
  placeOrder: (req: PlaceOrderRequest) =>
    apiRequest<PlaceOrderResponse>("/api/trading/order", { method: "POST", body: req }),
  getPositions: () =>
    apiRequest<PositionsResponse>("/api/trading/positions"),
  getOrders: () =>
    apiRequest<Order[]>("/api/trading/orders"),
  cancelOrder: (id: string) =>
    apiRequest<{ success: boolean }>(`/api/trading/order/${id}`, { method: "DELETE" }),
  getExchanges: () =>
    apiRequest<Exchange[]>("/api/trading/exchanges"),
  sliceOrder: (req: {
    symbol: string; side: string; quantity: number;
    algo?: string; duration_minutes?: number; num_slices?: number;
  }) =>
    apiRequest<Record<string, unknown>>("/api/trading/slice-order", { method: "POST", body: req }),
  getHistory: (params?: {
    symbol?: string; date_from?: string; date_to?: string;
    strategy?: string; limit?: number;
  }) => {
    const q = new URLSearchParams();
    if (params?.symbol) q.set("symbol", params.symbol);
    if (params?.date_from) q.set("date_from", params.date_from);
    if (params?.date_to) q.set("date_to", params.date_to);
    if (params?.strategy) q.set("strategy", params.strategy);
    q.set("limit", String(params?.limit ?? 50));
    return apiRequest<TradeHistoryResponse>(`/api/trading/history?${q.toString()}`);
  },
  getTradeDetail: (id: string) =>
    apiRequest<TradeDetail>(`/api/trading/history/${id}`),
};

// ponytail: backend takes single-segment symbols (BTC-USD, AAPL); slash splits the route -> 404
const apiSymbol = (s: string) => s.replace(/\//g, "-");

export const marketApi = {
  getPrice: (symbol: string) =>
    apiRequest<PriceResponse>(`/api/market/price/${apiSymbol(symbol)}`),
  getSentiment: () =>
    apiRequest<MarketSentiment>("/api/market/sentiment"),
  getCandles: (symbol: string) =>
    apiRequest<CandleStick[]>(`/api/market/candles/${apiSymbol(symbol)}`),
  // ponytail: backend wraps in {signals:[...], status}
  getSignals: async (): Promise<TradingSignal[]> => {
    const r = await apiRequest<TradingSignal[] | { signals?: TradingSignal[] }>("/api/market/signals");
    return Array.isArray(r) ? r : (r.signals ?? []);
  },
  getOrderBook: (symbol: string, limit: number = 20) =>
    apiRequest<OrderBookResponse>(`/api/market/orderbook/${apiSymbol(symbol)}?limit=${limit}`),
};

// ponytail: backend speaks snake_case; map to camelCase once at boundary
type AnyRec = Record<string, unknown>;
const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);

export const portfolioApi = {
  getSummary: () =>
    apiRequest<PortfolioSummary>("/api/portfolio/summary"),
  getPerformance: async (): Promise<PerformanceMetrics> => {
    const r = await apiRequest<PerformanceMetrics & AnyRec>("/api/portfolio/performance");
    return {
      sharpe: num(r.sharpe ?? r.sharpe_ratio),
      sortino: num(r.sortino ?? r.sortino_ratio),
      calmar: num(r.calmar),
      maxDrawdown: num(r.maxDrawdown ?? r.max_drawdown),
      winRate: num(r.winRate ?? r.win_rate),
      profitFactor: num(r.profitFactor ?? r.profit_factor),
      avgWin: num(r.avgWin ?? r.avg_win),
      avgLoss: num(r.avgLoss ?? r.avg_loss),
      totalTrades: num(r.totalTrades ?? r.total_trades),
      avgHoldingPeriod: typeof r.avgHoldingPeriod === "string" ? r.avgHoldingPeriod : "--",
    };
  },
  getEquityCurve: () =>
    apiRequest<EquityCurveResponse>("/api/portfolio/equity-curve"),
  getRisk: async (): Promise<RiskData> => {
    const r = await apiRequest<RiskData & AnyRec>("/api/portfolio/risk");
    return {
      var95: num(r.var95 ?? r.var_95),
      var99: num(r.var99 ?? r.var_99),
      cvar95: num(r.cvar95 ?? r.cvar_95),
      maxDrawdown: num(r.maxDrawdown ?? r.max_drawdown),
      currentDrawdown: num(r.currentDrawdown ?? r.current_drawdown),
      kellyFraction: num(r.kellyFraction ?? r.kelly_fraction),
      riskScore: num(r.riskScore ?? r.risk_score),
      checks: Array.isArray(r.checks) ? r.checks : [],
      correlationMatrix: Array.isArray(r.correlationMatrix) ? r.correlationMatrix : [],
      correlationLabels: Array.isArray(r.correlationLabels) ? r.correlationLabels : [],
    };
  },
};

export const memoryApi = {
  // ponytail: backend returns {results:[]}; normalize to {entries:[]} at boundary
  search: async (q: string, type?: string): Promise<MemorySearchResponse> => {
    const r = await apiRequest<MemorySearchResponse & { results?: MemoryEntry[] }>(
      `/api/memory/search?q=${encodeURIComponent(q)}${type ? `&type=${type}` : ""}`,
    );
    const entries = Array.isArray(r.entries) ? r.entries : (r.results ?? []);
    return { entries, total: r.total ?? entries.length };
  },
  store: (req: StoreMemoryRequest) =>
    apiRequest<{ id: string }>("/api/memory/store", { method: "POST", body: req }),
  getEntry: (id: string) =>
    apiRequest<MemoryEntry>(`/api/memory/entry/${id}`),
  deleteEntry: (id: string) =>
    apiRequest<{ success: boolean }>(`/api/memory/entry/${id}`, { method: "DELETE" }),
};

export const colonyApi = {
  list: () =>
    apiRequest<Colony[]>("/api/colony/list"),
  getDetail: (id: string) =>
    apiRequest<ColonyDetail>(`/api/colony/${id}`),
  create: (req: ColonyCreateRequest) =>
    apiRequest<Colony>("/api/colony/create", { method: "POST", body: req }),
  runTask: (id: string, task: string) =>
    apiRequest<{ result: string }>(`/api/colony/${id}/run`, { method: "POST", body: { task } }),
};

export const monitorApi = {
  getSummary: () => apiRequest<Record<string, unknown>>("/api/monitor/summary"),
  getHealth: () => apiRequest<Record<string, unknown>>("/api/monitor/health"),
  getMetrics: () => apiRequest<Record<string, unknown>>("/api/monitor/metrics"),
  getPnl: () => apiRequest<Record<string, unknown>>("/api/monitor/pnl"),
  getRegime: () => apiRequest<Record<string, unknown>>("/api/monitor/regime"),
  getRisk: () => apiRequest<Record<string, unknown>>("/api/monitor/risk"),
};

export const channelsApi = {
  list: () =>
    apiRequest<Channel[]>("/api/channels/list"),
  sendMessage: (channelId: string, content: string) =>
    apiRequest<{ success: boolean }>(`/api/channels/${channelId}/send`, {
      method: "POST",
      body: { content },
    }),
  updateConfig: (channelId: string, config: Record<string, string>) =>
    apiRequest<{ success: boolean }>(`/api/channels/${channelId}/config`, {
      method: "PUT",
      body: config,
    }),
};

export const securityApi = {
  getEvents: () =>
    apiRequest<SecurityEvent[]>("/api/security/events"),
  getStatus: () =>
    apiRequest<SecurityStatus>("/api/security/status"),
};

export const toolsApi = {
  // ponytail: backend wraps in {tools:[...]}; unwrap at boundary
  list: async (): Promise<Tool[]> => {
    const r = await apiRequest<Tool[] | { tools?: Tool[] }>("/api/tools/list");
    return Array.isArray(r) ? r : (r.tools ?? []);
  },
  execute: (toolId: string, params: Record<string, unknown>) =>
    apiRequest<ExecuteToolResponse>(`/api/tools/${toolId}/execute`, {
      method: "POST",
      body: { toolId, params },
    }),
};

export const brokersApi = {
  list: () =>
    apiRequest<BrokerListResponse>("/api/brokers/"),
  account: (name: string) =>
    apiRequest<MT5AccountInfo>(`/api/brokers/${name}/account`),
  positions: (name: string) =>
    apiRequest<BrokerPositionsResponse>(`/api/brokers/${name}/positions`),
  portfolio: (name: string) =>
    apiRequest<Record<string, unknown>>(`/api/brokers/${name}/portfolio`),
  placeOrder: (name: string, order: Record<string, unknown>) =>
    apiRequest<Record<string, unknown>>(`/api/brokers/${name}/order`, {
      method: "POST",
      body: order,
    }),
  register: (acc: Record<string, unknown>) =>
    apiRequest<Record<string, unknown>>("/api/brokers/register", {
      method: "POST",
      body: acc,
    }),
  modifyPosition: (name: string, ticket: number, sl: number | null, tp: number | null) =>
    apiRequest<Record<string, unknown>>(`/api/brokers/${name}/modify`, {
      method: "POST",
      body: { ticket, stop_loss: sl, take_profit: tp },
    }),
  closePosition: (name: string, ticket: number, volume?: number) =>
    apiRequest<Record<string, unknown>>(`/api/brokers/${name}/close/${ticket}`, {
      method: "POST",
      body: volume != null ? { volume } : {},
    }),
  riskConfig: () => apiRequest<Record<string, number>>("/api/risk-config"),
  updateRiskConfig: (cfg: Record<string, number>) =>
    apiRequest<Record<string, unknown>>("/api/risk-config", {
      method: "PUT",
      body: cfg,
    }),
  // GATE-6: multi-account (all logged-in MT5 terminals + all-ever-connected)
  accounts: () =>
    apiRequest<{ accounts: Array<{ login: number; server: string; name: string; equity: number; balance: number; currency: string; terminal_path: string }>; count: number }>("/api/trading/accounts"),
  ledger: () =>
    apiRequest<LedgerResponse>("/api/accounts/ledger"),
};

export const schedulerApi = {
  getStatus: () =>
    apiRequest<SchedulerStatus>("/api/scheduler/status"),
  start: (intervalMinutes?: number, symbols?: string[]) =>
    apiRequest<SchedulerStatus>("/api/scheduler/start", {
      method: "POST",
      body: { interval_minutes: intervalMinutes, symbols },
    }),
  stop: () =>
    apiRequest<SchedulerStatus>("/api/scheduler/stop", { method: "POST" }),
  triggerCycle: (symbols?: string[]) =>
    apiRequest<PipelineCycleResult>("/api/scheduler/cycle", {
      method: "POST",
      body: { symbols },
    }),
};

export interface SchedulerStatus {
  running: boolean;
  interval_minutes?: number;
  symbols?: string[];
  error?: string;
}

export interface PipelineCycleResult {
  total: number;
  success_count: number;
  results: Array<{
    symbol: string;
    success: boolean;
    signal: string;
    confidence: number;
    reason: string;
  }>;
}

export default apiRequest;

// ── Types ────────────────────────────────────────────────────────────

export type OrderSide = "buy" | "sell";
export type OrderType = "market" | "limit" | "stop" | "stop_limit" | "oco" | "oto";
export type OrderStatus = "pending" | "filled" | "active" | "canceled" | "rejected";
export type AgentStatus = "active" | "idle" | "warning" | "error" | "paused";
export type AgentEmotion =
  | "curious" | "focused" | "confident" | "cautious"
  | "analytical" | "patient" | "excited" | "alert"
  | "thoughtful" | "neutral" | "decisive";
export type ExchangeType = "Equity" | "Crypto" | "Prediction" | "DeFi";
export type ExchangeStatus = "connected" | "disconnected" | "degraded";
export type ProviderStatus = "connected" | "disconnected" | "degraded";
export type ColonyStatus = "active" | "idle" | "degraded";
export type MemoryEntryType = "knowledge" | "session" | "vector" | "condenser" | "paging";
export type DecisionImpact = "high" | "medium" | "low";
export type RiskCheckStatus = "pass" | "warning" | "fail";

// ── Market Types ─────────────────────────────────────────────────────
export interface MarketSymbol { symbol: string; price: number; change: number; volume: string; }
export interface SectorSentiment { name: string; sentiment: number; }
export interface MarketSentiment { overall: number; fear_greed: number; sectors: SectorSentiment[]; }
export interface PriceResponse { symbol: string; price: number; change: number; changePercent: number; timestamp: string; }
export interface CandleStick { time: string; open: number; high: number; low: number; close: number; }
export interface TradingSignal { id: number; time: string; agent: string; symbol: string; signal: "BUY" | "SELL" | "HOLD"; confidence: number; reason: string; price: number; change_pct: number; volume: number; }

// ── Trading Types ────────────────────────────────────────────────────
export interface Order { id: string; symbol: string; side: OrderSide; type: OrderType; quantity: number; price: number; status: OrderStatus; time: string; exchange: string; }
export interface PlaceOrderRequest { symbol: string; side: OrderSide; type: OrderType; quantity: number; price?: number; stopPrice?: number; exchange?: string; }
export interface PlaceOrderResponse { orderId: string; status: OrderStatus; message: string; }
export interface Position { symbol: string; name: string; quantity: number; avgPrice: number; currentPrice: number; pnl: number; pnlPercent: number; weight: number; side: "long" | "short"; }
export interface PositionsResponse { positions: Position[]; }
export interface Exchange { id: string; name: string; type: ExchangeType; status: ExchangeStatus; }

// ── Agent Types ──────────────────────────────────────────────────────
export interface Agent { id: string; name: string; status: AgentStatus; emotion: AgentEmotion; action: string; lastDecision: string; icon: string; type?: string; }
export interface KillSwitchStatusResponse {
  is_active: boolean;
  activated_at: string | null;
  activation_reason: string | null;
  auto_triggers?: number;
  manual_triggers?: number;
  total_resets?: number;
  message: string;
}
export interface AgentRunRequest { symbol: string; agentId?: string; }
export interface AgentRunResponse { success: boolean; result: string; agentId: string; }
export interface AgentStatusResponse { agents: Agent[]; kill_switch_active: boolean; }
export interface Decision { id: number; time: string; agent: string; decision: string; impact: DecisionImpact; }

// ── Backtest Types ───────────────────────────────────────────────────
export interface EquityCurvePoint { date: string; value: number; }
export interface DrawdownCurvePoint { date: string; value: number; }
export interface MonteCarloResult { simulations: number; meanReturn: number; p5Return: number; p95Return: number; worstCase: number; bestCase: number; }
export interface BacktestResult { id: string; strategy: string; symbol: string; startDate: string; endDate: string; initialCapital: number; finalValue: number; totalReturn: number; sharpe: number; maxDrawdown: number; winRate: number; totalTrades: number; equityCurve: EquityCurvePoint[]; drawdownCurve: DrawdownCurvePoint[]; monteCarlo: MonteCarloResult; }
export interface BacktestRunRequest { strategy?: string; symbol?: string; startDate?: string; endDate?: string; initialCapital?: number; engine?: string; factors?: string[]; }
export interface Strategy { id: string; name: string; description: string; category: string; asset_classes: string[]; timeframes: string[]; enabled: boolean; backtest?: { btc_return?: number; btc_sharpe?: number; eur_return?: number; eur_sharpe?: number; verdict?: string; reason?: string }; }
export interface FactorZoo { name: string; count: number; description: string; }

// ── Portfolio Types ──────────────────────────────────────────────────
export interface PortfolioPosition { symbol: string; name: string; quantity: number; avgPrice: number; currentPrice: number; pnl: number; pnlPercent: number; weight: number; side: "long" | "short"; }
export interface AllocationBucket { name: string; value: number; color: string; }
export interface PortfolioSummary { totalValue: number; dayPnl: number; dayPnlPercent: number; totalPnl: number; totalPnlPercent: number; cashBalance: number; investedAmount: number; positions: PortfolioPosition[]; allocation: AllocationBucket[]; }
export interface PerformanceMetrics { sharpe: number; sortino: number; calmar: number; maxDrawdown: number; winRate: number; profitFactor: number; avgWin: number; avgLoss: number; totalTrades: number; avgHoldingPeriod: string; }
export interface EquityCurveResponse { points: EquityCurvePoint[]; }
export interface RiskCheck { id: number; name: string; status: RiskCheckStatus; value: string; limit: string; }
export interface RiskData { var95: number; var99: number; cvar95: number; maxDrawdown: number; currentDrawdown: number; kellyFraction: number; riskScore: number; checks: RiskCheck[]; correlationMatrix: number[][]; correlationLabels: string[]; }

// ── Memory Types ─────────────────────────────────────────────────────
export interface MemoryEntry { id: string; type: MemoryEntryType; key: string; content: string; timestamp: number; relevance: number; }
export interface StoreMemoryRequest { key: string; type: MemoryEntryType; content: string; }
export interface MemorySearchResponse { entries: MemoryEntry[]; total: number; }

// ── Other Types ──────────────────────────────────────────────────────
export interface DataProvider { name: string; status: ProviderStatus; type: string; latency: string; }
export interface Colony { id: string; name: string; status: ColonyStatus; health: number; agents: number; capacity: number; schedule: string; }
export interface ColonyAgent { id: string; name: string; role: string; type: string; status: AgentStatus; lastActive: string; }
export interface ColonyDetail extends Colony { memberAgents: ColonyAgent[]; topology: string; }
export interface ColonyCreateRequest { name: string; description?: string; capacity?: number; schedule?: string; }
export interface Channel { id: string; name: string; type: string; status: string; config: Record<string, string>; messages: number; }
export interface SecurityEvent { id: string; type: string; severity: string; message: string; timestamp: string; detail: string; agent: string; }
export interface SecurityStatus { sandboxRunning: boolean; permissions: number; activeRules: number; }
export interface Tool { id: string; name: string; description: string; status: string; category: string; executions: number; lastUsed: string; }

// ── Brokers (multi-account MT5: Exness / Valutrades / etc) ────────
export interface BrokerAccount { name: string; role: string; connected: boolean; healthy: boolean; state: string; }
export interface BrokerListResponse { accounts: BrokerAccount[]; count: number; }
export interface BrokerPosition { symbol: string; side: string; quantity: number; entry_price: number; current_price: number; unrealized_pnl: number; ticket?: number | null; stop_loss?: number | null; take_profit?: number | null; }
export interface BrokerPositionsResponse { account: string; positions: BrokerPosition[]; }
export interface MT5AccountInfo { login: number; balance: number; equity: number; margin: number; margin_free: number; margin_level: number; server: string; currency: string; leverage: number; }

// ── Account Ledger (GATE-6: all-ever-connected MT5 accounts) ──────
export interface LedgerAccount {
  login: number; name: string; server: string; group: string;
  first_seen: string; last_seen: string; total_trades: number;
  total_pnl: number; status: string;
}
export interface LedgerResponse { accounts: LedgerAccount[]; count: number; }
export interface OrderBookLevel {
  price: number;
  quantity: number;
  total: number | null;
}

export interface OrderBookResponse {
  symbol: string;
  exchange: string;
  bids: OrderBookLevel[];
  asks: OrderBookLevel[];
  bid_depth: number;
  ask_depth: number;
  spread: number;
  spread_pct: number;
  mid_price: number;
  timestamp: string;
  source: string;
}

export interface TradeDetail {
  id: string;
  ticket: number | null;
  symbol: string;
  side: "buy" | "sell";
  volume: number;
  entry_price: number;
  exit_price: number;
  entry_time: string;
  exit_time: string;
  pnl: number;
  pnl_pct: number | null;
  commission: number;
  swap: number;
  strategy: string | null;
  broker: string | null;
  comment: string | null;
}

export interface TradeHistoryResponse {
  trades: TradeDetail[];
  total_count: number;
  limit: number;
  filters: Record<string, unknown>;
}

export interface ExecuteToolResponse { success: boolean; result: string; }

// ── Config API (dynamic settings) ──────────────────────────────────

// ── Walk-Forward Types ─────────────────────────────────────────────
export interface WalkForwardRequest {
  strategy: string;
  symbol?: string;
  period?: string;
  mode?: "rolling" | "anchored" | "cpcv";
  train_window?: number;
  test_window?: number;
}
export interface WalkForwardFold {
  fold: number;
  train_start: string;
  train_end: string;
  test_start: string;
  test_end: string;
  is_sharpe: number;
  oos_sharpe: number;
  is_return: number;
  oos_return: number;
  is_max_dd: number;
  oos_max_dd: number;
}
export interface WalkForwardResult {
  strategy: string;
  mode: string;
  n_folds: number;
  folds: WalkForwardFold[];
  aggregate: {
    mean_is_sharpe: number;
    mean_oos_sharpe: number;
    std_oos_sharpe: number;
    mean_oos_return: number;
    degradation_ratio: number;
  };
  stability: {
    sharpe_stability: number;
    return_stability: number;
    decay_score: number;
    overall_stability: number;
  };
}
export interface BatchWalkForwardResult {
  total: number;
  validated: number;
  results: Array<{
    strategy: string;
    n_folds: number;
    mean_oos_sharpe: number;
    mean_oos_return: number;
    decayed: boolean;
  }>;
}
export interface WalkForwardStatus {
  total_strategies: number;
  validated_count: number;
  decayed_count: number;
  strategies: Array<{
    name: string;
    n_validations: number;
    best_oos_sharpe: number;
    avg_oos_sharpe: number;
    decay_count: number;
  }>;
}
export interface TuneRequest {
  strategy: string;
  symbol?: string;
  period?: string;
  param_grid?: Record<string, unknown>;
  n_windows?: number;
  top_n?: number;
}
export interface TuneResult {
  strategy: string;
  n_evaluated: number;
  n_windows: number;
  results: Array<{
    params: Record<string, unknown>;
    sharpe: number;
    return_pct: number;
    max_dd: number;
    win_rate: number;
  }>;
}
export interface EvolutionStatus {
  enabled: boolean;
  total_attempts: number;
  accepted: number;
  rejected: number;
  acceptance_rate: number;
  last_attempts: Array<{
    strategy: string;
    timestamp: string;
    baseline_sharpe: number;
    mutated_sharpe: number;
    accepted: boolean;
  }>;
}

export interface StrategyPerformance {
  winRate: number;
  sharpe: number;
  totalPnl: number;
  trades: number;
  period: string;
}

export interface StrategyComparison {
  strategies: Strategy[];
  metrics: Record<string, Record<string, number>>;
}

export const strategiesApi = {
  toggle: (id: string, enabled: boolean) =>
    apiRequest<{ success: boolean }>(`/api/strategies/${id}/toggle`, { method: "POST", body: { name: id, enabled } }),
  updateParams: (id: string, params: Record<string, unknown>) =>
    apiRequest<{ success: boolean }>(`/api/strategies/${id}/params`, { method: "PUT", body: params }),
  performance: (id: string) =>
    apiRequest<StrategyPerformance>(`/api/strategies/${id}/performance`),
  // ponytail: one call for all rows; per-id stays as fallback
  performanceAll: () =>
    apiRequest<Record<string, StrategyPerformance | null>>(`/api/strategies/performance`),
  compare: (ids: string[]) =>
    apiRequest<StrategyComparison>(`/api/strategies/compare`, { method: "POST", body: { ids } }),
};

export const evolutionApi = {
  status: () =>
    apiRequest<EvolutionApiResponse<EvolutionStats>>("/api/evolution/status"),
  strategies: (limit = 50) =>
    apiRequest<EvolutionApiResponse<StrategySnapshot[]>>(`/api/evolution/strategies?limit=${limit}`),
  trades: (limit = 20) =>
    apiRequest<EvolutionApiResponse<ClosedTrade[]>>(`/api/evolution/trades?limit=${limit}`),
  config: () =>
    apiRequest<EvolutionApiResponse<Record<string, unknown>>>("/api/evolution/config"),
  updateConfig: (key: string, value: string) =>
    apiRequest<{ success: boolean }>(`/api/evolution/config?key=${encodeURIComponent(key)}&value=${encodeURIComponent(value)}`, { method: "POST" }),
};

export const configApi = {
  getConfig: () =>
    apiRequest<Record<string, unknown>>("/api/credentials"),
  updateConfig: (data: Record<string, unknown>) =>
    apiRequest<{ success: boolean }>("/api/credentials", { method: "PUT", body: data }),
};

export interface ConfigFileMeta {
  name: string; description: string; kind: string; editable: boolean;
  exists: boolean; size: number; modified: number | null; path: string;
}
export interface ConfigFileContent {
  name: string; exists: boolean; raw: string; parsed: unknown; kind: string;
}
export const configFilesApi = {
  list: () =>
    apiRequest<{ files: ConfigFileMeta[] }>("/api/config/files"),
  read: (name: string) =>
    apiRequest<ConfigFileContent>(`/api/config/files/${encodeURIComponent(name)}`),
  write: (name: string, body: { raw?: string; data?: unknown }) =>
    apiRequest<ConfigFileContent>(`/api/config/files/${encodeURIComponent(name)}`, {
      method: "PUT",
      body,
    }),
};

// ── Committee / Evaluator API ─────────────────────────────────────

export const committeeApi = {
  // ponytail: backend wraps in {sessions:[]}; unwrap at boundary
  listDecisions: async (limit = 50): Promise<CommitteeDecision[]> => {
    const r = await apiRequest<CommitteeDecision[] | { sessions?: CommitteeDecision[] }>(`/api/council/list?limit=${limit}`);
    return Array.isArray(r) ? r : (r.sessions ?? []);
  },
  getStats: () =>
    apiRequest<CommitteeStats>("/api/council/stats"),
  getDecision: (id: string) =>
    apiRequest<CommitteeDecision>(`/api/council/${id}`),
  runDebate: (req: { symbol: string; strategy?: string }) =>
    apiRequest<DebateResult>("/api/debate/new", { method: "POST", body: req }),
  runWeightedVote: (req: { symbol: string; votes: AgentVote[] }) =>
    apiRequest<DebateResult>("/api/debate/weighted", { method: "POST", body: req }),
};

export const evaluatorApi = {
  // ponytail: backend wraps in {strategies:[...], count} with sparse fields; normalize
  getRegistry: async (): Promise<StrategyRegistryEntry[]> => {
    const r = await apiRequest<StrategyRegistryEntry[] | { strategies?: Array<Partial<StrategyRegistryEntry>> }>("/api/strategy/registry");
    const list = Array.isArray(r) ? r : (r.strategies ?? []);
    return list.map((s, i) => ({
      id: typeof s.id === "string" ? s.id : `strategy-${i}`,
      name: typeof s.name === "string" ? s.name : "Unknown",
      description: typeof s.description === "string" ? s.description : "",
      category: typeof s.category === "string" ? s.category : "unclassified",
      enabled: typeof s.enabled === "boolean" ? s.enabled : true,
      asset_classes: Array.isArray(s.asset_classes) ? s.asset_classes as string[] : [],
      timeframes: Array.isArray(s.timeframes) ? s.timeframes as string[] : [],
    }) as StrategyRegistryEntry);
  },
  getStrategy: (name: string) =>
    apiRequest<StrategyRegistryEntry>(`/api/strategy/registry/${name}`),
  getEvolutionStatus: () =>
    apiRequest<EvaluatorEvolutionStatus>("/api/backtest/evolution/status"),
  getPipelineStatus: () =>
    apiRequest<PipelineStatus>("/api/pipeline/status"),
};

export const causalApi = {
  getStatus: () =>
    apiRequest<CausalStatus>("/api/causal/status"),
  // ponytail: backend returns flat COT signal, not {instruments:[]}
  getCotData: async (): Promise<CotData> => {
    const r = await apiRequest<CotData & AnyRec>("/api/causal/cot");
    return {
      updated_at: typeof r.updated_at === "string" ? r.updated_at : null,
      instruments: Array.isArray(r.instruments) ? r.instruments : [],
    };
  },
  getMsi: () =>
    apiRequest<MsiData>("/api/causal/msi"),
  // ponytail: backend returns {pairs:{key:{pair_name,diverged,zscore}}}; map to array at boundary
  getSmtPairs: async (): Promise<SmtPair[]> => {
    const r = await apiRequest<SmtPair[] | { pairs?: SmtPair[] | Record<string, AnyRec> }>("/api/causal/smt/pairs");
    if (Array.isArray(r)) return r;
    const p = r.pairs;
    if (Array.isArray(p)) return p;
    if (p && typeof p === "object") {
      return Object.entries(p).map(([k, v]) => ({
        pair: typeof v.pair_name === "string" ? v.pair_name : k,
        strength: num(v.strength ?? v.zscore),
        divergence: Boolean(v.divergence ?? v.diverged ?? false),
        description: typeof v.severity === "string" ? v.severity : "",
      }) as SmtPair);
    }
    return [];
  },
  // ponytail: backend thesis guard returns {stage,action,n_active_theses}; map to display shape
  getThesis: async (): Promise<ThesisData> => {
    const r = await apiRequest<ThesisData & AnyRec>("/api/causal/thesis");
    if (typeof r.current_thesis === "string") return r as ThesisData;
    return {
      current_thesis: typeof r.stage === "string" ? String(r.stage).replace(/_/g, " ") : "No active thesis",
      confidence: num(r.confidence),
      drift: num(r.drift),
      factors: Array.isArray(r.factors) ? r.factors as string[] : [],
    };
  },
  // ponytail: backend returns {asset_biases:{SYM:val}}; map to rows
  getBiases: async (): Promise<BiasData[]> => {
    const r = await apiRequest<unknown>("/api/causal/biases");
    if (Array.isArray(r)) return r as BiasData[];
    const m = (r as AnyRec)?.asset_biases;
    if (m && typeof m === "object") {
      return Object.entries(m).map(([name, v]) => {
        const n = num(v);
        return {
          name,
          direction: n > 0.15 ? "bullish" : n < -0.15 ? "bearish" : "neutral",
          strength: Math.abs(n),
          source: "causal",
        } as BiasData;
      });
    }
    return [];
  },
  // ponytail: backend returns {classification,dxy_change_pct,...}; map
  getMacroWeather: async (): Promise<MacroWeather> => {
    const r = await apiRequest<MacroWeather & AnyRec>("/api/causal/weather");
    if (typeof r.regime === "string") return r as MacroWeather;
    return {
      regime: typeof r.classification === "string" ? String(r.classification).replace(/_/g, " ") : "Unknown",
      risk_on: typeof r.risk_on === "boolean" ? r.risk_on : false,
      vix: typeof r.vix === "number" ? r.vix : null,
      dxy: num(r.dxy ?? r.dxy_change_pct) || null,
      yields: r.yields && typeof r.yields === "object" ? r.yields as Record<string, number> : {},
    };
  },
  // ponytail: backend returns phase object; map known phases to stage rows
  getPipeline: async (): Promise<CausalPipelineStage[]> => {
    const r = await apiRequest<CausalPipelineStage[] & AnyRec>("/api/causal/pipeline");
    if (Array.isArray(r)) return r;
    if (r && typeof r === "object") {
      return Object.keys(r)
        .filter((k) => k.startsWith("phase"))
        .map((k) => ({
          id: k,
          name: k.replace(/_/g, " "),
          status: "idle" as const,
          last_run: null,
          data_points: 0,
        }));
    }
    return [];
  },
};

// ── Committee Types ────────────────────────────────────────────────

export interface AgentVote {
  agent: string;
  vote: "bull" | "bear" | "neutral";
  confidence: number;
  reasoning: string;
}

export interface CommitteeDecision {
  id: string;
  timestamp: string;
  symbol: string;
  decision: "BUY" | "SELL" | "HOLD" | "NO_TRADE";
  confidence: number;
  votes: AgentVote[];
  risk_veto: boolean;
  risk_reason?: string;
}

export interface CommitteeStats {
  total_decisions: number;
  buy_count: number;
  sell_count: number;
  hold_count: number;
  no_trade_count: number;
  avg_confidence: number;
  risk_veto_count: number;
}

export interface DebateResult {
  decision: string;
  confidence: number;
  votes: AgentVote[];
  risk_veto: boolean;
  reasoning: string;
}

export interface StrategyRegistryEntry {
  id: string;
  name: string;
  description: string;
  category: string;
  asset_classes: string[];
  timeframes: string[];
  enabled: boolean;
}

export interface EvaluatorEvolutionStatus {
  total_strategies: number;
  active_strategies: number;
  disabled_strategies: number;
  last_evaluation: string | null;
  last_evolution: string | null;
}

export interface PipelineStatus {
  running: boolean;
  last_cycle: string | null;
  cycle_count: number;
  success_rate: number;
  stages: Array<{
    id: string;
    name: string;
    status: "active" | "idle" | "error" | "disabled";
    last_run: string | null;
  }>;
}

export interface CausalStatus {
  running: boolean;
  last_update: string | null;
  components: Record<string, boolean>;
}

export interface CotData {
  updated_at: string | null;
  instruments: Array<{
    name: string;
    net_long: number;
    net_short: number;
    change_week: number;
    sentiment: "bullish" | "bearish" | "neutral";
  }>;
}

export interface MsiData {
  value: number;
  label: string;
  components: Record<string, number>;
}

export interface SmtPair {
  pair: string;
  divergence: boolean;
  strength: number;
  description: string;
}

export interface ThesisData {
  current_thesis: string;
  confidence: number;
  drift: number;
  factors: string[];
}

export interface BiasData {
  name: string;
  direction: "bullish" | "bearish" | "neutral";
  strength: number;
  source: string;
}

export interface MacroWeather {
  regime: string;
  risk_on: boolean;
  vix: number | null;
  dxy: number | null;
  yields: Record<string, number>;
}

export interface CausalPipelineStage {
  id: string;
  name: string;
  status: "active" | "idle" | "error";
  last_run: string | null;
  data_points: number;
}

// ── Evolution Types ──────────────────────────────────────────────────

export interface EvolutionApiResponse<T> {
  success: boolean;
  data: T;
}

export interface EvolutionStats {
  total_trades: number;
  active_strategies: number;
  disabled_count: number;
  last_run: string | null;
  total_pnl: number;
}

export interface StrategySnapshot {
  id: number;
  run_id: number;
  strategy_name: string;
  timeframe: string | null;
  sharpe: number | null;
  sortino: number | null;
  win_rate: number | null;
  profit_factor: number | null;
  max_drawdown: number | null;
  avg_return: number | null;
  trade_count: number;
  action: string | null;
  action_reason: string | null;
  run_timestamp: string | null;
  run_trigger: string | null;
}

export interface ClosedTrade {
  id: number;
  timestamp: string;
  symbol: string;
  strategy: string;
  timeframe: string | null;
  direction: string;
  entry_price: number | null;
  exit_price: number | null;
  pnl: number | null;
  pnl_pct: number | null;
  hold_hours: number | null;
}
