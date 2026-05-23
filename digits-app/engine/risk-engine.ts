/**
 * risk-engine.ts
 *
 * Pure safety-rule layer — NO React, NO API calls.
 * Decides whether trading is allowed and when to stop the bot.
 */

import type { BotConfig, BotState } from '@/types/bot.types';

// ─── Cooldown settings ────────────────────────────────────────────────────────

/** Number of ticks to pause trading after a loss streak is triggered */
export const LOSS_COOLDOWN_TICKS = 15;

/** How many consecutive losses trigger a cooldown */
export const LOSS_STREAK_TRIGGER = 2;

/** Hard max drawdown (USD) — overrides bot config as an absolute floor */
export const HARD_MAX_DRAWDOWN = 90;

// ─── Should we stop? ─────────────────────────────────────────────────────────

export interface StopCheck {
  shouldStop: boolean;
  reason: string | null;
}

export function checkStopConditions(state: BotState, config: BotConfig): StopCheck {
  // Already stopped
  if (state.stopped) {
    return { shouldStop: true, reason: state.stopReason };
  }

  // Profit target reached
  if (config.profitTarget > 0 && state.pnl >= config.profitTarget) {
    return { shouldStop: true, reason: `Profit target reached (+$${config.profitTarget.toFixed(2)})` };
  }

  // Loss limit breached (lossLimit is stored as a positive number)
  if (config.lossLimit > 0 && state.pnl <= -config.lossLimit) {
    return { shouldStop: true, reason: `Loss limit reached (-$${config.lossLimit.toFixed(2)})` };
  }

  // Max trades cap
  if (config.maxTrades > 0 && state.trades >= config.maxTrades) {
    return { shouldStop: true, reason: `Max trades reached (${config.maxTrades})` };
  }

  // Hard drawdown stop
  if (state.maxDrawdown >= HARD_MAX_DRAWDOWN) {
    return { shouldStop: true, reason: `Hard drawdown limit ($${HARD_MAX_DRAWDOWN}) hit` };
  }

  return { shouldStop: false, reason: null };
}

// ─── Can we place a trade right now? ─────────────────────────────────────────

export function canTrade(state: BotState): boolean {
  if (!state.running || state.stopped) return false;
  if (state.cooldown > 0) return false;
  return true;
}

// ─── Update PnL and streaks after a trade result ─────────────────────────────

export interface TradeOutcome {
  win: boolean;
  winAmount: number;
  lossAmount: number;
}

export function applyTradeResult(state: BotState, outcome: TradeOutcome): BotState {
  const next = { ...state };

  next.trades += 1;

  if (outcome.win) {
    next.pnl += outcome.winAmount;
    next.wins += 1;
    next.winStreak += 1;
    next.lossStreak = 0;
  } else {
    next.pnl -= outcome.lossAmount;
    next.losses += 1;
    next.lossStreak += 1;
    next.winStreak = 0;

    if (next.lossStreak >= LOSS_STREAK_TRIGGER) {
      next.cooldown = LOSS_COOLDOWN_TICKS;
    }
  }

  if (next.pnl > next.peakPnl) {
    next.peakPnl = next.pnl;
  }

  const drawdown = next.peakPnl - next.pnl;
  if (drawdown > next.maxDrawdown) {
    next.maxDrawdown = drawdown;
  }

  return next;
}

// ─── Tick down cooldown ───────────────────────────────────────────────────────

export function tickCooldown(state: BotState): BotState {
  if (state.cooldown <= 0) return state;
  return { ...state, cooldown: state.cooldown - 1 };
}
