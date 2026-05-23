/**
 * digits-strategy.ts
 *
 * Pure logic layer — NO API calls, NO React, NO side-effects.
 * This is a 1-to-1 TypeScript port of the Python "Over 2" strategy.
 *
 * Inputs:  a sliding window of last-digits from recent ticks
 * Outputs: a StrategySignal (shouldTrade / contractType / barrier / reason)
 */

import type { StrategySignal } from '@/types/bot.types';

// ─── Strategy Settings ────────────────────────────────────────────────────────

/** How many ticks to keep in the analysis window */
export const WINDOW_SIZE = 60;

/** Minimum % of low digits (0, 1, 2) needed to trigger "dominance" */
export const DIGIT_PERCENT_THRESHOLDS: Record<number, number> = {
  0: 11,
  1: 11,
  2: 11,
};

/** How many consecutive high digits (≥3) needed to confirm entry */
export const CONFIRMATION_LENGTH = 3;

/** The barrier digit — we predict the next digit will be OVER this */
export const OVER_BARRIER = 2;

// ─── Analysis ─────────────────────────────────────────────────────────────────

/**
 * Run the Over-2 strategy over a window of last digits.
 *
 * @param window  - circular buffer / array of recent last-digits (newest last)
 */
export function analyzeWindow(window: number[]): StrategySignal {
  if (window.length < WINDOW_SIZE) {
    return {
      shouldTrade: false,
      contractType: 'DIGITOVER',
      digitBarrier: OVER_BARRIER,
      reason: `Building window… ${window.length}/${WINDOW_SIZE}`,
    };
  }

  const recent = window.slice(-WINDOW_SIZE);
  const len = recent.length;

  // ── Dominance (OR logic): any low-digit exceeds its threshold ────────────
  const pct: Record<number, number> = {};
  for (const d of [0, 1, 2]) {
    pct[d] = (recent.filter((x) => x === d).length / len) * 100;
  }

  const dominance =
    pct[0] > DIGIT_PERCENT_THRESHOLDS[0] ||
    pct[1] > DIGIT_PERCENT_THRESHOLDS[1] ||
    pct[2] > DIGIT_PERCENT_THRESHOLDS[2];

  // ── Confirmation: last N digits are all ≥3 ───────────────────────────────
  const tail = recent.slice(-CONFIRMATION_LENGTH);
  const confirmation = tail.length === CONFIRMATION_LENGTH && tail.every((d) => d >= 3);

  if (dominance && confirmation) {
    return {
      shouldTrade: true,
      contractType: 'DIGITOVER',
      digitBarrier: OVER_BARRIER,
      reason: '>>> ENTRY SIGNAL  (Over 2) — dominance + confirmation met',
    };
  }

  if (dominance) {
    return {
      shouldTrade: false,
      contractType: 'DIGITOVER',
      digitBarrier: OVER_BARRIER,
      reason: `Dominance met (${Object.entries(pct)
        .map(([d, p]) => `d${d}:${p.toFixed(1)}%`)
        .join(' ')}) — awaiting ${CONFIRMATION_LENGTH} high digits`,
    };
  }

  return {
    shouldTrade: false,
    contractType: 'DIGITOVER',
    digitBarrier: OVER_BARRIER,
    reason: 'Watching — no dominance yet',
  };
}

// ─── Digit extraction ─────────────────────────────────────────────────────────

/**
 * Extract the last digit from a raw quote price, respecting pip precision.
 */
export function extractLastDigit(price: number, pipSize: number): number {
  const str = price.toFixed(pipSize);
  return parseInt(str[str.length - 1], 10);
}
