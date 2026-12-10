import { z } from 'zod'

/** Fair price check: a reference price for a stock from CoinGecko perpetual-futures index prices. */

const optionalNumber = z.coerce.number().nullish().catch(null)

export const derivativeSchema = z.object({
  market: z.string().nullish(),
  symbol: z.string().nullish(),
  index_id: z.string().nullish(),
  rwa_id: z.string().nullish(),
  exchange_id: z.string().nullish(),
  contract_type: z.string().nullish(),
  price: optionalNumber,
  index: optionalNumber,
  basis: optionalNumber,
  spread: optionalNumber,
  funding_rate: optionalNumber,
  open_interest: optionalNumber,
  volume_24h: optionalNumber,
  last_traded_at: optionalNumber,
  expired_at: z.unknown().optional(),
})
export const derivativesSchema = z.array(derivativeSchema)
export type Derivative = z.infer<typeof derivativeSchema>

export type PerpSource = {
  exchange: string
  symbol: string
  index: number
  openInterestUsd: number
  fundingRate: number | null
  lastTradedAt: string
}

export type PerpReference = {
  price: number
  fundingRate: number | null
  sources: PerpSource[]
  asOf: string
}

export type Verdict = 'fair' | 'slight_premium' | 'slight_discount' | 'premium' | 'discount'

/** Seconds after which a perp ticker no longer counts as live. */
export const MAX_TICKER_AGE_SEC = 7200
/** Tickers further than this from the plain median are dropped as outliers. */
export const MAX_DEVIATION = 0.03

type Live = { market: string; symbol: string; index: number; oi: number; funding: number | null; traded: number }

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

/**
 * Open-interest-weighted median of live perpetual index prices for one RWA.
 * Returns null when fewer than two tickers survive the freshness and outlier filters.
 */
export function perpReference(tickers: Derivative[], rwaId: string, nowSec: number): PerpReference | null {
  const live: Live[] = []
  for (const t of tickers) {
    if (t.rwa_id !== rwaId || t.contract_type !== 'perpetual') continue
    const index = t.index ?? 0
    const oi = t.open_interest ?? 0
    const traded = t.last_traded_at ?? 0
    if (!(index > 0) || !(oi > 0) || !(traded > 0) || nowSec - traded > MAX_TICKER_AGE_SEC) continue
    live.push({
      market: t.market ?? t.exchange_id ?? 'Unknown',
      symbol: t.symbol ?? '',
      index, oi, traded,
      funding: typeof t.funding_rate === 'number' && Number.isFinite(t.funding_rate) ? t.funding_rate : null,
    })
  }
  if (live.length < 2) return null

  const plain = median(live.map((t) => t.index))
  const kept = live.filter((t) => Math.abs(t.index / plain - 1) <= MAX_DEVIATION)
  if (kept.length < 2) return null

  const byIndex = [...kept].sort((a, b) => a.index - b.index)
  const totalOi = byIndex.reduce((sum, t) => sum + t.oi, 0)
  let cumulative = 0
  let price = byIndex[byIndex.length - 1].index
  for (const t of byIndex) {
    cumulative += t.oi
    if (cumulative >= totalOi / 2) {
      price = t.index
      break
    }
  }

  const withFunding = kept.filter((t) => t.funding !== null)
  const fundingOi = withFunding.reduce((sum, t) => sum + t.oi, 0)
  const fundingRate = withFunding.length && fundingOi > 0
    ? withFunding.reduce((sum, t) => sum + (t.funding as number) * t.oi, 0) / fundingOi
    : null

  return {
    price,
    fundingRate,
    sources: [...kept].sort((a, b) => b.oi - a.oi).map((t) => ({
      exchange: t.market,
      symbol: t.symbol,
      index: t.index,
      openInterestUsd: t.oi,
      fundingRate: t.funding,
      lastTradedAt: new Date(t.traded * 1000).toISOString(),
    })),
    asOf: new Date(nowSec * 1000).toISOString(),
  }
}

/** Percentage a price sits above (positive) or below (negative) a reference. */
export function premiumPct(price: number | null | undefined, reference: number | null | undefined): number | null {
  if (price == null || reference == null || !Number.isFinite(price) || !Number.isFinite(reference) || reference <= 0) return null
  return (price - reference) / reference * 100
}

export function verdict(pct: number | null): Verdict | null {
  if (pct === null || !Number.isFinite(pct)) return null
  if (Math.abs(pct) <= 0.5) return 'fair'
  if (pct > 2) return 'premium'
  if (pct < -2) return 'discount'
  return pct > 0 ? 'slight_premium' : 'slight_discount'
}
