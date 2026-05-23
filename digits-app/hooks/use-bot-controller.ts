'use client';

/**
 * use-bot-controller.ts
 *
 * Heart of the bot: manages the run loop, wires strategy → risk engine → executor.
 *
 * Responsibilities:
 *  ✔ Start / Stop lifecycle
 *  ✔ PnL + streak tracking
 *  ✔ Stop condition enforcement
 *  ✔ Cooldown management
 *  ✔ Forwarding signals to trade executor
 *
 * Does NOT own WebSocket or proposal state — it receives those via params.
 */

import { useState, useRef, useCallback, useEffect } from 'react';
import { analyzeWindow, extractLastDigit, WINDOW_SIZE } from '@/strategy/digits-strategy';
import { checkStopConditions, canTrade, applyTradeResult, tickCooldown } from '@/engine/risk-engine';
import { executeTrade } from '@/engine/trade-executor';
import { makeBotState } from '@/types/bot.types';
import type { BotConfig, BotState } from '@/types/bot.types';
import type { DerivWS, Tick, ProposalInfo } from '@deriv/core';

export interface UseBotControllerParams {
  ws: DerivWS | null;
  isConnected: boolean;
  /** Latest tick from the WS subscription */
  currentTick: Tick | null;
  pipSize: number;
  activeSymbol: string | null;
  /** Live getter for the current proposal (from useProposal) */
  getProposal: () => ProposalInfo | null;
  /** Win/loss amounts derived from proposal payout vs stake */
  winAmount: number;
  lossAmount: number;
}

export interface UseBotControllerReturn {
  botState: BotState;
  isRunning: boolean;
  start: (config: BotConfig) => void;
  stop: () => void;
  /** Digit window (last WINDOW_SIZE digits) for display */
  digitWindow: number[];
  recentTrades: Array<{ win: boolean; pnlAfter: number; timestamp: number }>;
}

export function useBotController({
  ws,
  isConnected,
  currentTick,
  pipSize,
  activeSymbol,
  getProposal,
  winAmount,
  lossAmount,
}: UseBotControllerParams): UseBotControllerReturn {
  const [botState, setBotState] = useState<BotState>(makeBotState());
  const [digitWindow, setDigitWindow] = useState<number[]>([]);
  const [recentTrades, setRecentTrades] = useState<Array<{ win: boolean; pnlAfter: number; timestamp: number }>>([]);

  // Use refs for values accessed inside async loops to avoid stale closures
  const botStateRef = useRef<BotState>(makeBotState());
  const configRef = useRef<BotConfig | null>(null);
  const digitWindowRef = useRef<number[]>([]);
  const runningRef = useRef(false);
  const tradingRef = useRef(false); // prevent concurrent trades

  // Sync ref → state for display
  const syncState = useCallback((s: BotState) => {
    botStateRef.current = s;
    setBotState({ ...s });
  }, []);

  // ── Process each new tick ────────────────────────────────────────────────
  useEffect(() => {
    if (!currentTick || !runningRef.current) return;

    const digit = extractLastDigit(currentTick.quote, pipSize);

    // Update window
    const newWindow = [...digitWindowRef.current, digit];
    if (newWindow.length > WINDOW_SIZE) newWindow.shift();
    digitWindowRef.current = newWindow;
    setDigitWindow([...newWindow]);

    // Tick down cooldown
    const state = tickCooldown(botStateRef.current);
    syncState(state);

    // Run strategy analysis
    const signal = analyzeWindow(newWindow);

    // Update signal text in state
    const stateWithSignal = { ...botStateRef.current, lastSignal: signal.reason };
    syncState(stateWithSignal);

    // Check stop conditions
    const config = configRef.current;
    if (!config) return;

    const stopCheck = checkStopConditions(botStateRef.current, config);
    if (stopCheck.shouldStop) {
      const stopped = { ...botStateRef.current, running: false, stopped: true, stopReason: stopCheck.reason };
      syncState(stopped);
      runningRef.current = false;
      return;
    }

    // Check if we can trade
    if (!signal.shouldTrade || !canTrade(botStateRef.current) || tradingRef.current) return;
    if (!ws || !isConnected || !activeSymbol) return;

    // Execute trade asynchronously
    tradingRef.current = true;
    executeTrade(ws, getProposal, config)
      .then((result) => {
        if (!result.success) {
          console.warn('[BotController] Trade failed:', result.error);
          return;
        }

        const outcome = {
          win: result.win,
          winAmount,
          lossAmount,
        };

        const nextState = applyTradeResult(botStateRef.current, outcome);
        syncState(nextState);

        setRecentTrades((prev) => [
          ...prev.slice(-49),
          { win: result.win, pnlAfter: nextState.pnl, timestamp: Date.now() },
        ]);

        // Re-check stop after trade
        const postStop = checkStopConditions(nextState, config);
        if (postStop.shouldStop) {
          const stopped = { ...nextState, running: false, stopped: true, stopReason: postStop.reason };
          syncState(stopped);
          runningRef.current = false;
        }
      })
      .finally(() => {
        tradingRef.current = false;
      });

  // We intentionally only re-run when currentTick changes
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTick]);

  // ── Start ────────────────────────────────────────────────────────────────
  const start = useCallback((config: BotConfig) => {
    configRef.current = config;
    digitWindowRef.current = [];
    tradingRef.current = false;
    runningRef.current = true;

    const fresh = { ...makeBotState(), running: true };
    syncState(fresh);
    setDigitWindow([]);
    setRecentTrades([]);
  }, [syncState]);

  // ── Stop ─────────────────────────────────────────────────────────────────
  const stop = useCallback(() => {
    runningRef.current = false;
    syncState({ ...botStateRef.current, running: false });
  }, [syncState]);

  return {
    botState,
    isRunning: botState.running,
    start,
    stop,
    digitWindow,
    recentTrades,
  };
}
