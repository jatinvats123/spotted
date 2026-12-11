import type { SpotRecord } from '@/features/collection/types'
import type { DiscoverItem } from '@/services/market-api'

export const PENDING_REFETCH_MS = 10_000
export const PENDING_MAX_REFETCHES = 6

/** Gainers and losers merged into one strip, biggest absolute 24h move first, each stock once. */
export function interleaveMovers(gainers: DiscoverItem[], losers: DiscoverItem[]): DiscoverItem[] {
  const seen = new Set<string>()
  return [...gainers, ...losers]
    .filter((item) => item.change24h !== null && Number.isFinite(item.change24h))
    .sort((a, b) => Math.abs(b.change24h ?? 0) - Math.abs(a.change24h ?? 0))
    .filter((item) => (seen.has(item.mint) ? false : (seen.add(item.mint), true)))
}

/** The newest `limit` spots that point to a stock screen, one per stock. */
export function recentSpots(items: SpotRecord[], limit = 5): SpotRecord[] {
  const seen = new Set<string>()
  return [...items]
    .filter((item) => !!item.rwaId)
    .sort((a, b) => b.ts - a.ts)
    .filter((item) => (seen.has(item.rwaId!) ? false : (seen.add(item.rwaId!), true)))
    .slice(0, limit)
}

/** While the server is still building its catalog, poll every 10 s for up to 6 refetches; otherwise the normal interval. */
export function discoverRefetchInterval(catalogPending: boolean, updates: number, normalMs: number | false): number | false {
  if (catalogPending) return updates <= PENDING_MAX_REFETCHES ? PENDING_REFETCH_MS : false
  return normalMs
}
