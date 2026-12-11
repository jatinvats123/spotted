/** Pure helpers for the stock screen (unit-tested; no React Native imports). */

import type { PerpSource } from '@/services/market-api'

/** Percent change from `from` to `to`; null when either is missing or `from` is not positive. */
export function changePct(from: number | null | undefined, to: number | null | undefined): number | null {
  if (from == null || to == null || !(from > 0)) return null
  return ((to - from) / from) * 100
}

export type StripPoint = { key: string; value: number; position: number }

/** Places the fair-price values on one line between min and max, padded by ±0.5%. */
export function fairStrip(values: { key: string; value: number | null }[]): { min: number; max: number; points: StripPoint[] } | null {
  const known = values.filter((v): v is { key: string; value: number } => typeof v.value === 'number' && v.value > 0)
  if (known.length < 2) return null
  const min = Math.min(...known.map((v) => v.value)) * 0.995
  const max = Math.max(...known.map((v) => v.value)) * 1.005
  return { min, max, points: known.map((v) => ({ key: v.key, value: v.value, position: (v.value - min) / (max - min) })) }
}

/** "TSLAX is 0.25% below the perp index." */
export function fairSentence(symbol: string, premiumPct: number | null, kind: 'perp_index' | 'tokenized_market' | null): string | null {
  if (premiumPct === null || kind === null) return null
  const target = kind === 'perp_index' ? 'the perp index' : 'the tokenized market price'
  if (Math.abs(premiumPct) < 0.005) return `${symbol} matches ${target}.`
  return `${symbol} is ${Math.abs(premiumPct).toFixed(2)}% ${premiumPct > 0 ? 'above' : 'below'} ${target}.`
}

/** "Perp index · Binance, Bybit +4 more", exchanges ordered by open interest. */
/** "69 markets · Binance, Bybit +3 more": the perp markets behind the index, largest open interest first. */
export function perpSourcesLine(sources: PerpSource[]): string {
  const exchanges: string[] = []
  for (const source of [...sources].sort((a, b) => b.openInterestUsd - a.openInterestUsd)) {
    const name = source.exchange.replace(/\s*\((derivatives|futures|perpetual|perps?)\)\s*$/i, '').replace(/\s+(derivatives|futures)$/i, '')
    if (!exchanges.includes(name)) exchanges.push(name)
  }
  if (exchanges.length === 0) return 'CoinGecko derivatives'
  const extra = exchanges.length - 2
  const markets = `${sources.length} ${sources.length === 1 ? 'market' : 'markets'}`
  return `${markets} · ${exchanges.slice(0, 2).join(', ')}${extra > 0 ? ` +${extra} more` : ''}`
}

/** "just now", "4m ago", "3h ago", "2d ago". */
export function timeAgo(ms: number, nowMs: number): string {
  const seconds = Math.max(0, Math.round((nowMs - ms) / 1000))
  if (seconds < 60) return 'just now'
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 48) return `${hours}h ago`
  return `${Math.floor(hours / 24)}d ago`
}

/**
 * True when the activity sample doesn't reach back across the whole window:
 * then the numbers only describe the last N trades, and the screen must say so.
 */
export function sampleLimited(oldestTs: number | null, windowMs: number, nowMs: number): boolean {
  return oldestTs !== null && oldestTs > nowMs - windowMs
}

export function authorityLabel(authority: string | null | undefined): string {
  return authority ? 'Held by the issuer' : 'Renounced'
}

/** The version to sell: the best one if the wallet holds it, else any held version. */
export function sellableMint(versionMints: (string | null)[], bestMint: string | null, heldMints: Set<string>): string | null {
  if (bestMint && heldMints.has(bestMint)) return bestMint
  return versionMints.find((mint): mint is string => !!mint && heldMints.has(mint)) ?? null
}
