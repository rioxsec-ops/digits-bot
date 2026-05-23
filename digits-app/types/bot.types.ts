// ─── Bot Configuration ────────────────────────────────────────────────────────
// Parameters supplied by the user before starting the bot

export interface BotConfig {
  /** USD amount staked per trade */
  stake: number;
  /** Number of ticks for each contract */
  ticks: number;
  /** Stop the bot when cumulative PnL reaches this value (USD) */
  profitTarget: number;
  /** Stop the bot when cumulative loss reaches this value (USD, positive number) */
  lossLimit: number;
  /** Maximum number of trades in this session (0 = unlimited) */
  maxTrades: number;
}

// ─── Bot Runtime State ────────────────────────────────────────────────────────

export interface BotState {
  running: boolean;
  /** Cumulative profit/loss in USD */
  pnl: number;
  /** Total number of completed trades this session */
  trades: number;
  wins: number;
  losses: number;
  /** Current consecutive win streak */
  winStreak: number;
  /** Current consecutive loss streak */
  lossStreak: number;
  /** All-time peak PnL during this session */
  peakPnl: number;
  /** Maximum drawdown observed during this session */
  maxDrawdown: number;
  /** Ticks remaining in cooldown after a loss streak */
  cooldown: number;
  /** Human-readable description of the current strategy signal */
  lastSignal: string;
  /** Whether the bot was stopped by a hard stop condition */
  stopped: boolean;
  /** Short reason string if stopped early */
  stopReason: string | null;
}

// ─── Strategy Signal ─────────────────────────────────────────────────────────

export interface StrategySignal {
  shouldTrade: boolean;
  contractType: string;
  /** Digit barrier (used for OVER/UNDER/MATCH/DIFFER) */
  digitBarrier: number;
  reason: string;
}

// ─── Trade Record ─────────────────────────────────────────────────────────────

export interface TradeRecord {
  contractType: string;
  digitBarrier: number;
  win: boolean;
  pnlAfter: number;
  timestamp: number;
}

// ─── Default values ───────────────────────────────────────────────────────────

export const DEFAULT_BOT_CONFIG: BotConfig = {
  stake: 1,
  ticks: 1,
  profitTarget: 10,
  lossLimit: 20,
  maxTrades: 0,
};

export function makeBotState(): BotState {
  return {
    running: false,
    pnl: 0,
    trades: 0,
    wins: 0,
    losses: 0,
    winStreak: 0,
    lossStreak: 0,
    peakPnl: 0,
    maxDrawdown: 0,
    cooldown: 0,
    lastSignal: 'Waiting for window to fill…',
    stopped: false,
    stopReason: null,
  };
}
