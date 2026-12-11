import { changeSince } from '@/features/collection/collection-math'
import type { LivePrices, SpotRecord } from '@/features/collection/types'
import { lastCloseMs, marketStatus } from '@/features/market/market-hours'

export type CloseSnapshot = { closeMs: number; prices: LivePrices }
const MINUTE = 60_000

export function digestWindow(now: number) {
  const market = marketStatus(now)
  const closeMs = market.open ? null : lastCloseMs(now)
  const toOpen = market.nextChangeMs - now
  const opensInMinutes = closeMs !== null && toOpen > 0 && toOpen <= 45 * MINUTE ? Math.ceil(toOpen / MINUTE) : null
  return { closeMs, opensInMinutes }
}

export function closeSnapshot(previous: CloseSnapshot | null, closeMs: number, prices: LivePrices): CloseSnapshot {
  return previous?.closeMs === closeMs ? previous : { closeMs, prices }
}

export function digestChanges(spots: SpotRecord[], snapshot: LivePrices, prices: LivePrices) {
  const seen = new Set<string>()
  const moves: { symbol: string; change: number }[] = []
  for (const spot of spots) {
    if (!spot.mint || seen.has(spot.mint)) continue
    seen.add(spot.mint)
    const change = changeSince(snapshot[spot.mint]?.priceUsd ?? null, prices[spot.mint]?.priceUsd)
    if (change !== null) moves.push({ symbol: spot.symbol, change })
  }
  if (!moves.length) return null
  const average = moves.reduce((sum, item) => sum + item.change, 0) / moves.length
  const biggest = moves.reduce((best, item) => Math.abs(item.change) > Math.abs(best.change) ? item : best)
  return { average, biggest }
}
