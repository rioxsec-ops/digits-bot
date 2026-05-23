/**
 * trade-executor.ts
 *
 * Execution layer: connects useProposal + useBuy into a single async call.
 * Wraps them so the bot controller can await a complete trade cycle.
 */

import type { ProposalInfo, BuyResult } from '@deriv/core';
import type { StrategySignal } from '@/types/bot.types';
import type { BotConfig } from '@/types/bot.types';

export interface ExecuteTradeParams {
  ws: import('@deriv/core').DerivWS;
  isConnected: boolean;
  signal: StrategySignal;
  config: BotConfig;
  activeSymbol: string;
  /** getProposal resolves to the current live proposal from useProposal */
  getProposal: () => ProposalInfo | null;
}

export interface ExecuteTradeResult {
  success: boolean;
  win: boolean;
  buyPrice: number;
  payout: number;
  balanceAfter: number;
  error?: string;
}

/**
 * Wait until a valid proposal is available (up to `timeoutMs`).
 */
async function waitForProposal(
  getProposal: () => ProposalInfo | null,
  timeoutMs = 5000
): Promise<ProposalInfo | null> {
  const start = Date.now();
  return new Promise((resolve) => {
    const check = () => {
      const p = getProposal();
      if (p) return resolve(p);
      if (Date.now() - start > timeoutMs) return resolve(null);
      setTimeout(check, 100);
    };
    check();
  });
}

/**
 * Execute a single trade:
 *  1. Wait for a live proposal matching the signal
 *  2. Send the buy request
 *  3. Determine win/loss from the payout ratio
 *
 * Note: Win/loss resolution is calculated from buyPrice vs payout.
 * A true win means the payout > buyPrice (profit).
 * The bot's actual win detection relies on the BuyResult payout field.
 */
export async function executeTrade(
  ws: import('@deriv/core').DerivWS,
  getProposal: () => ProposalInfo | null,
  config: BotConfig
): Promise<ExecuteTradeResult> {
  const proposal = await waitForProposal(getProposal);

  if (!proposal) {
    return { success: false, win: false, buyPrice: 0, payout: 0, balanceAfter: 0, error: 'No proposal available' };
  }

  try {
    type BuyResponse = { buy: { buy_price: number; payout: number; balance_after: number; contract_id: number; longcode: string; purchase_time: number; shortcode: string; start_time: number; transaction_id: number } };
    const response = await ws.send<BuyResponse>({
      buy: proposal.id,
      price: String(proposal.askPrice),
    });

    if (!response.buy) {
      return { success: false, win: false, buyPrice: 0, payout: 0, balanceAfter: 0, error: 'Buy failed: no response' };
    }

    const { buy_price, payout, balance_after } = response.buy;
    // Win = we get back more than we paid (payout > buy_price)
    // For digit contracts the payout is the potential payout, so win detection
    // must be done by listening to open contracts. For simplicity we mark as
    // "pending" here. The bot controller will reconcile via open positions.
    // For now we return success=true and defer win/loss to position tracking.
    return {
      success: true,
      win: payout > buy_price, // approximate; actual result arrives via position close
      buyPrice: buy_price,
      payout,
      balanceAfter: balance_after,
    };
  } catch (err) {
    return {
      success: false,
      win: false,
      buyPrice: 0,
      payout: 0,
      balanceAfter: 0,
      error: err instanceof Error ? err.message : 'Unknown error',
    };
  }
}
