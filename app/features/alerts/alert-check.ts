import { alertCrossing, changeSince, formatPct, uniqueMints } from '@/features/collection/collection-math'
import type { LivePrices, SpotRecord } from '@/features/collection/types'

export const ALERT_THRESHOLDS = [5, 10] as const

export type AlertNotice = {
  spotId: string
  mint: string | null
  symbol: string
  direction: 'up' | 'down'
  title: string
  body: string
  rwaId?: string
}

export type AlertCheckDeps = {
  load: () => Promise<SpotRecord[]>
  save: (spots: SpotRecord[]) => Promise<void>
  prices: (mints: string[]) => Promise<LivePrices>
  notify: (notice: AlertNotice) => Promise<void>
  now?: () => number
}

const usd = (value: number) => '$' + value.toLocaleString('en-US', { maximumFractionDigits: value >= 100 ? 2 : 4 })
const dateLabel = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' })

export function buildNotice(spot: SpotRecord, nowPriceUsd: number, direction: 'up' | 'down'): AlertNotice {
  const change = changeSince(spot.priceUsd, nowPriceUsd)
  const verb = direction === 'up' ? 'up' : 'down'
  return {
    spotId: spot.id,
    mint: spot.mint,
    symbol: spot.symbol,
    direction,
    rwaId: spot.rwaId,
    title: `${spot.symbol} is ${verb} ${formatPct(change === null ? null : Math.abs(change)).replace('+', '')} since you spotted it`,
    body: `Now ${usd(nowPriceUsd)} · spotted at ${spot.priceUsd === null ? '—' : usd(spot.priceUsd)} on ${dateLabel.format(spot.ts)}. Data by CoinGecko.`,
  }
}

/**
 * One pass: price every watched spot, notify each new threshold crossing, and record it so the
 * same move is not announced twice. Returns how many notifications were sent.
 */
export async function runAlertCheck(deps: AlertCheckDeps): Promise<number> {
  const spots = await deps.load()
  const watched = spots.filter((spot) => spot.alert && spot.mint)
  if (watched.length === 0) return 0
  const prices = await deps.prices(uniqueMints(watched))
  const fired = new Map<string, 'up' | 'down'>()
  for (const spot of watched) {
    if (!spot.mint) continue
    const now = prices[spot.mint]?.priceUsd
    const direction = alertCrossing(spot, now)
    if (!direction || now == null) continue
    await deps.notify(buildNotice(spot, now, direction))
    fired.set(spot.id, direction)
  }
  if (fired.size === 0) return 0
  const at = (deps.now ?? Date.now)()
  // Re-read so a change the user made while we were pricing isn't overwritten.
  const latest = await deps.load()
  await deps.save(latest.map((spot) => {
    const direction = fired.get(spot.id)
    return direction && spot.alert ? { ...spot, alert: { ...spot.alert, firedAt: at, firedDirection: direction } } : spot
  }))
  return fired.size
}
