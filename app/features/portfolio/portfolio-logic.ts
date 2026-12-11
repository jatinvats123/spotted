import type { SpotRecord } from '@/features/collection/types'
import type { DiscoverItem, Holding } from '@/services/market-api'

export type PortfolioSegment = 'owned' | 'spotted'

/** `?segment=spotted` wins; otherwise Owned when a wallet is connected, else Spotted. */
export function initialSegment(param: string | string[] | undefined, connected: boolean): PortfolioSegment {
  const value = Array.isArray(param) ? param[0] : param
  if (value === 'spotted' || value === 'owned') return value
  return connected ? 'owned' : 'spotted'
}

/** Stock holdings and everything else, each largest value first. Zero balances are dropped. */
export function splitHoldings(holdings: Holding[]): { stocks: Holding[]; other: Holding[] } {
  const held = holdings.filter((h) => (h.balance ?? 0) > 0).sort((a, b) => b.valueUsd - a.valueUsd)
  return { stocks: held.filter((h) => h.isStock), other: held.filter((h) => !h.isStock) }
}

/** Unrealized PnL as a percent of cost (value minus PnL). Null when the cost is unknown or not positive. */
export function pnlPctOfCost(valueUsd: number, pnlUsd: number | null): number | null {
  if (pnlUsd === null || !Number.isFinite(pnlUsd) || !Number.isFinite(valueUsd)) return null
  const cost = valueUsd - pnlUsd
  return cost > 0 ? (pnlUsd / cost) * 100 : null
}

/** "+$12.40 (+3.1%)": `format` renders a signed money amount. */
export function pnlLabel(pnlUsd: number | null, pct: number | null, format: (usd: number) => string): string | null {
  if (pnlUsd === null || !Number.isFinite(pnlUsd)) return null
  const money = format(pnlUsd)
  if (pct === null || !Number.isFinite(pct)) return money
  const sign = pct > 0 ? '+' : pct < 0 ? '−' : ''
  return `${money} (${sign}${Math.abs(pct).toFixed(1)}%)`
}

/** The stock screen id for a mint, from the Discover catalog or the user's spots. */
export function rwaIdForMint(mint: string, catalog: DiscoverItem[], spots: SpotRecord[]): string | null {
  return catalog.find((item) => item.mint === mint)?.rwaId ?? spots.find((spot) => spot.mint === mint && spot.rwaId)?.rwaId ?? null
}
