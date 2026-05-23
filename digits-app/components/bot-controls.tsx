'use client';

/**
 * bot-controls.tsx
 *
 * UI-only component. Renders the bot configuration form + Start/Stop button.
 * Zero trading logic — all it does is collect inputs and call onStart/onStop.
 */

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import type { BotConfig, BotState } from '@/types/bot.types';
import { DEFAULT_BOT_CONFIG } from '@/types/bot.types';

interface BotControlsProps {
  botState: BotState;
  isRunning: boolean;
  onStart: (config: BotConfig) => void;
  onStop: () => void;
  isConnected: boolean;
  isAuthenticated: boolean;
}

function fmt(val: number): string {
  return (val >= 0 ? '+' : '') + val.toFixed(2);
}

export function BotControls({
  botState,
  isRunning,
  onStart,
  onStop,
  isConnected,
  isAuthenticated,
}: BotControlsProps) {
  const [stake, setStake] = useState(String(DEFAULT_BOT_CONFIG.stake));
  const [ticks, setTicks] = useState(String(DEFAULT_BOT_CONFIG.ticks));
  const [profitTarget, setProfitTarget] = useState(String(DEFAULT_BOT_CONFIG.profitTarget));
  const [lossLimit, setLossLimit] = useState(String(DEFAULT_BOT_CONFIG.lossLimit));
  const [maxTrades, setMaxTrades] = useState(String(DEFAULT_BOT_CONFIG.maxTrades));

  function handleStart() {
    const config: BotConfig = {
      stake: Math.max(0.35, parseFloat(stake) || DEFAULT_BOT_CONFIG.stake),
      ticks: Math.max(1, parseInt(ticks, 10) || DEFAULT_BOT_CONFIG.ticks),
      profitTarget: parseFloat(profitTarget) || DEFAULT_BOT_CONFIG.profitTarget,
      lossLimit: Math.abs(parseFloat(lossLimit)) || DEFAULT_BOT_CONFIG.lossLimit,
      maxTrades: parseInt(maxTrades, 10) || 0,
    };
    onStart(config);
  }

  const pnlColor =
    botState.pnl > 0
      ? 'text-green-600 dark:text-green-400'
      : botState.pnl < 0
        ? 'text-red-500 dark:text-red-400'
        : 'text-muted-foreground';

  const winRate =
    botState.trades > 0 ? ((botState.wins / botState.trades) * 100).toFixed(1) : '—';

  return (
    <div className="space-y-4">
      {/* ── Config inputs ─────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="bot-stake" className="text-xs text-muted-foreground">
            Stake (USD)
          </Label>
          <Input
            id="bot-stake"
            type="number"
            value={stake}
            disabled={isRunning}
            onChange={(e) => setStake(e.target.value)}
            onKeyDown={(e) => ['e', 'E', '+', '-'].includes(e.key) && e.preventDefault()}
            min={0.35}
            step="0.01"
            labelRight="$"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="bot-ticks" className="text-xs text-muted-foreground">
            Ticks
          </Label>
          <Input
            id="bot-ticks"
            type="number"
            value={ticks}
            disabled={isRunning}
            onChange={(e) => setTicks(e.target.value)}
            onKeyDown={(e) => ['e', 'E', '+', '-'].includes(e.key) && e.preventDefault()}
            min={1}
            max={10}
            step={1}
            labelRight="t"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="bot-profit" className="text-xs text-muted-foreground">
            Profit Target
          </Label>
          <Input
            id="bot-profit"
            type="number"
            value={profitTarget}
            disabled={isRunning}
            onChange={(e) => setProfitTarget(e.target.value)}
            min={0}
            step="0.5"
            labelRight="$"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="bot-loss" className="text-xs text-muted-foreground">
            Loss Limit
          </Label>
          <Input
            id="bot-loss"
            type="number"
            value={lossLimit}
            disabled={isRunning}
            onChange={(e) => setLossLimit(e.target.value)}
            min={0}
            step="0.5"
            labelRight="$"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="bot-max-trades" className="text-xs text-muted-foreground">
          Max Trades <span className="text-muted-foreground/60">(0 = unlimited)</span>
        </Label>
        <Input
          id="bot-max-trades"
          type="number"
          value={maxTrades}
          disabled={isRunning}
          onChange={(e) => setMaxTrades(e.target.value)}
          min={0}
          step={1}
        />
      </div>

      {/* ── Signal ────────────────────────────────────────────────────── */}
      {(isRunning || botState.trades > 0) && (
        <div className="rounded-lg border border-border bg-muted/20 p-3 space-y-1">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">
            Strategy Signal
          </p>
          <p className="text-xs font-mono text-foreground leading-relaxed">
            {botState.cooldown > 0
              ? `⏸ Cooldown — ${botState.cooldown} ticks remaining`
              : botState.lastSignal}
          </p>
        </div>
      )}

      {/* ── Stats ─────────────────────────────────────────────────────── */}
      {botState.trades > 0 && (
        <div className="rounded-lg border border-border bg-muted/20 p-3 grid grid-cols-2 gap-y-2 gap-x-4 text-xs">
          <div className="flex justify-between">
            <span className="text-muted-foreground">PnL</span>
            <span className={`font-bold tabular-nums ${pnlColor}`}>{fmt(botState.pnl)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Win rate</span>
            <span className="font-medium tabular-nums">{winRate}%</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Trades</span>
            <span className="font-medium tabular-nums">{botState.trades}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">W / L</span>
            <span className="font-medium tabular-nums">
              <span className="text-green-600 dark:text-green-400">{botState.wins}</span>
              {' / '}
              <span className="text-red-500 dark:text-red-400">{botState.losses}</span>
            </span>
          </div>
          {botState.maxDrawdown > 0 && (
            <div className="flex justify-between col-span-2">
              <span className="text-muted-foreground">Max drawdown</span>
              <span className="font-medium tabular-nums text-orange-500">${botState.maxDrawdown.toFixed(2)}</span>
            </div>
          )}
        </div>
      )}

      {/* ── Stop reason banner ────────────────────────────────────────── */}
      {botState.stopped && botState.stopReason && (
        <div className="rounded-lg border border-orange-300 dark:border-orange-700 bg-orange-50 dark:bg-orange-950/30 px-3 py-2">
          <p className="text-xs text-orange-700 dark:text-orange-400 font-medium">
            ⛔ Bot stopped: {botState.stopReason}
          </p>
        </div>
      )}

      {/* ── Start / Stop button ───────────────────────────────────────── */}
      <Button
        className="w-full h-10 rounded-full"
        variant={isRunning ? 'destructive' : 'default'}
        disabled={!isConnected || !isAuthenticated}
        onClick={isRunning ? onStop : handleStart}
      >
        {isRunning ? (
          <span className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
            Stop Bot
          </span>
        ) : (
          'Start Bot'
        )}
      </Button>

      {!isAuthenticated && (
        <p className="text-center text-xs text-muted-foreground">Log in to use the bot</p>
      )}
    </div>
  );
}
