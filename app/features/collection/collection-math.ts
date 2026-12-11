import type { LivePrices, SpotRecord } from './types'

/** Percent change from the spotted price to now. */
export function changeSince(spotPriceUsd: number | null, nowPriceUsd: number | null | undefined): number | null {
  if (spotPriceUsd === null || !(spotPriceUsd > 0) || nowPriceUsd == null || !(nowPriceUsd > 0)) return null
  return ((nowPriceUsd - spotPriceUsd) / spotPriceUsd) * 100
}

/** Distinct mints, newest spot first, capped for one batched price request. */
export function uniqueMints(spots: SpotRecord[], max = 30): string[] {
  return [...new Set(spots.flatMap(({ mint }) => mint ? [mint] : []))].slice(0, max)
}

export type CollectionSummary = {
  count: number
  pricedCount: number
  avgChangePct: number | null
  best: { spot: SpotRecord; changePct: number } | null
}

export function summarize(spots: SpotRecord[], prices: LivePrices | undefined): CollectionSummary {
  const changes = spots
    .map((spot) => ({ spot, changePct: changeSince(spot.priceUsd, spot.mint ? prices?.[spot.mint]?.priceUsd : undefined) }))
    .filter((entry): entry is { spot: SpotRecord; changePct: number } => entry.changePct !== null)
  const avg = changes.length ? changes.reduce((sum, entry) => sum + entry.changePct, 0) / changes.length : null
  const best = changes.reduce<CollectionSummary['best']>((top, entry) => (!top || entry.changePct > top.changePct ? entry : top), null)
  return { count: spots.length, pricedCount: changes.length, avgChangePct: avg, best }
}

/**
 * Whether an alert should fire now: the move since spotting reached the threshold in a direction
 * that has not been notified yet. Crossing back the other way can fire again.
 */
export function alertCrossing(spot: SpotRecord, nowPriceUsd: number | null | undefined): 'up' | 'down' | null {
  if (!spot.alert) return null
  const change = changeSince(spot.priceUsd, nowPriceUsd)
  if (change === null || Math.abs(change) < spot.alert.thresholdPct) return null
  const direction = change > 0 ? 'up' : 'down'
  return spot.alert.firedDirection === direction ? null : direction
}

export type WidgetRow = { symbol: string; priceUsd: number | null; changePct: number | null }

/** Most recent distinct holdings for the home-screen widget. */
export function widgetRows(spots: SpotRecord[], prices: LivePrices | undefined, max = 3): WidgetRow[] {
  const seen = new Set<string>()
  const rows: WidgetRow[] = []
  for (const spot of spots) {
    if (!spot.mint || seen.has(spot.mint)) continue
    seen.add(spot.mint)
    const now = prices?.[spot.mint]?.priceUsd ?? null
    rows.push({ symbol: spot.symbol, priceUsd: now, changePct: changeSince(spot.priceUsd, now) })
    if (rows.length === max) break
  }
  return rows
}

export function formatPct(value: number | null, digits = 1): string {
  if (value === null) return '—'
  const sign = value > 0 ? '+' : value < 0 ? '−' : ''
  return `${sign}${Math.abs(value).toFixed(digits)}%`
}
