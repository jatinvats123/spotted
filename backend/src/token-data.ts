import { Hono } from 'hono'
import { z } from 'zod'
import { ApiError, createCoinGecko, infoSchema, lenientMetric, mintPattern, optionalNotFound, poolsSchema, priceSchema, tokenSchema } from './coingecko'
import { normalizeOnchain } from './normalize'

/** GeckoTerminal data for one Solana token: chart, recent trades and holders. Mounted at /v1/onchain/token. */

type Bindings = { COINGECKO_API_KEY?: string }

const priceTtl = 60
const metadataTtl = 3600

// ---------- Chart ----------

export const RANGES = {
  '1D': { timeframe: 'minute', aggregate: 15, limit: 96, ttl: 60 },
  '1W': { timeframe: 'hour', aggregate: 1, limit: 168, ttl: 600 },
  '1M': { timeframe: 'hour', aggregate: 4, limit: 180, ttl: 600 },
  '3M': { timeframe: 'day', aggregate: 1, limit: 90, ttl: 600 },
} as const
export type Range = keyof typeof RANGES

export function parseRange(value: string | undefined): Range {
  const range = (value ?? '1W').toUpperCase()
  if (!(range in RANGES)) throw new ApiError(400, 'invalid_range', 'Choose a range of 1D, 1W, 1M or 3M.')
  return range as Range
}

const ohlcvRow = z.array(z.coerce.number()).min(6)
export const ohlcvSchema = z.object({
  data: z.object({ attributes: z.object({ ohlcv_list: z.array(ohlcvRow.nullable().catch(null)).default([]) }) }),
  meta: z.object({
    base: z.object({ name: z.string().nullish(), symbol: z.string().nullish() }).nullish(),
    quote: z.object({ symbol: z.string().nullish() }).nullish(),
  }).nullish(),
})

export function normalizeOhlcv(range: Range, data: z.infer<typeof ohlcvSchema>) {
  const candles = data.data.attributes.ohlcv_list
    .filter((row): row is number[] => !!row && row.slice(0, 6).every(Number.isFinite) && row[0] > 0)
    .map(([t, o, h, l, c, v]) => ({ t: t * 1000, o, h, l, c, v }))
    .sort((a, b) => a.t - b.t)
  return {
    range,
    candles,
    base: { symbol: data.meta?.base?.symbol ?? null, name: data.meta?.base?.name ?? null },
    quote: { symbol: data.meta?.quote?.symbol ?? null },
  }
}

// ---------- Activity ----------

export const tradesSchema = z.object({
  data: z.array(z.object({
    attributes: z.object({
      kind: z.string().nullish(),
      volume_in_usd: lenientMetric,
      tx_from_address: z.string().nullish(),
      tx_hash: z.string().nullish(),
      is_anomalous: z.boolean().nullish(),
      pool_dex: z.string().nullish(),
      block_timestamp: z.string().nullish(),
      from_token_address: z.string().nullish(),
      to_token_address: z.string().nullish(),
      price_from_in_usd: lenientMetric,
      price_to_in_usd: lenientMetric,
    }),
  }).nullable().catch(null)).default([]),
})

export function shortAddress(address: string) {
  return address.length > 10 ? address.slice(0, 4) + '…' + address.slice(-4) : address
}

type Trade = { kind: 'buy' | 'sell'; usd: number; priceUsd: number | null; wallet: string; fullWallet: string; ts: number; txHash: string | null; dex: string | null }

function windowStats(trades: Trade[], fromMs: number) {
  const inWindow = trades.filter((t) => t.ts >= fromMs)
  const buys = inWindow.filter((t) => t.kind === 'buy')
  const sells = inWindow.filter((t) => t.kind === 'sell')
  return {
    buys: buys.length,
    sells: sells.length,
    buyUsd: buys.reduce((sum, t) => sum + t.usd, 0),
    sellUsd: sells.reduce((sum, t) => sum + t.usd, 0),
    uniqueWallets: new Set(inWindow.map((t) => t.fullWallet)).size,
  }
}

export function normalizeActivity(mint: string, data: z.infer<typeof tradesSchema>, nowMs: number) {
  const trades: Trade[] = []
  for (const item of data.data) {
    const a = item?.attributes
    if (!a || a.is_anomalous === true) continue
    if (a.kind !== 'buy' && a.kind !== 'sell') continue
    const ts = a.block_timestamp ? Date.parse(a.block_timestamp) : NaN
    if (!Number.isFinite(ts) || a.volume_in_usd == null) continue
    const priceUsd = a.from_token_address === mint ? a.price_from_in_usd ?? null
      : a.to_token_address === mint ? a.price_to_in_usd ?? null : null
    const fullWallet = a.tx_from_address ?? ''
    trades.push({
      kind: a.kind, usd: a.volume_in_usd, priceUsd, wallet: shortAddress(fullWallet), fullWallet, ts,
      txHash: a.tx_hash ?? null, dex: a.pool_dex ?? null,
    })
  }
  trades.sort((a, b) => b.ts - a.ts)
  return {
    trades: trades.slice(0, 20).map(({ fullWallet: _ignored, ...trade }) => trade),
    h1: windowStats(trades, nowMs - 3_600_000),
    h24: windowStats(trades, nowMs - 86_400_000),
    sampleSize: trades.length,
    oldestTs: trades.length ? trades[trades.length - 1].ts : null,
  }
}

// ---------- Holders ----------

export const holdersChartSchema = z.object({
  data: z.object({
    attributes: z.object({
      token_holders_list: z.array(z.tuple([z.string(), z.coerce.number()]).nullable().catch(null)).default([]),
    }),
  }),
})

export const topHoldersSchema = z.object({
  data: z.object({
    attributes: z.object({
      holders: z.array(z.object({
        rank: z.coerce.number().nullish(),
        address: z.string(),
        label: z.string().nullish(),
        percentage: lenientMetric,
        value: lenientMetric,
      }).nullable().catch(null)).default([]),
    }),
  }),
})

export type HolderDistribution = { top10: number | null; from11to20: number | null; from21to40: number | null; rest: number | null }

export function normalizeDistribution(info?: z.infer<typeof infoSchema>): HolderDistribution | null {
  const d = info?.data.attributes.holders?.distribution_percentage
  if (!d) return null
  return { top10: d.top_10 ?? null, from11to20: d['11_20'] ?? null, from21to40: d['21_40'] ?? null, rest: d.rest ?? null }
}

export function normalizeHolders(
  chart: z.infer<typeof holdersChartSchema> | undefined,
  top: z.infer<typeof topHoldersSchema> | undefined,
  info: z.infer<typeof infoSchema> | undefined,
) {
  const series = (chart?.data.attributes.token_holders_list ?? [])
    .filter((row): row is [string, number] => !!row && Number.isFinite(Date.parse(row[0])) && Number.isFinite(row[1]))
    .map(([date, count]) => [Date.parse(date), count] as [number, number])
    .sort((a, b) => a[0] - b[0])
  const first = series[0]?.[1]
  const last = series[series.length - 1]?.[1]
  const count = info?.data.attributes.holders?.count ?? last ?? null
  const change30d = first != null && last != null && series.length > 1 ? last - first : null
  return {
    count,
    change30d,
    changePct30d: change30d != null && first ? change30d / first * 100 : null,
    series,
    top: (top?.data.attributes.holders ?? [])
      .filter((h): h is NonNullable<typeof h> => !!h)
      .slice(0, 10)
      .map((h, i) => ({ rank: h.rank ?? i + 1, address: h.address, label: h.label ?? null, percentage: h.percentage ?? null, valueUsd: h.value ?? null })),
    distribution: normalizeDistribution(info),
  }
}

// ---------- Routes ----------

function validMint(mint: string) {
  if (!mintPattern.test(mint)) throw new ApiError(400, 'invalid_mint', 'Enter a valid Solana mint address.')
  return mint
}

export const tokenData = new Hono<{ Bindings: Bindings }>()

tokenData.get('/:mint', async (c) => {
  const mint = validMint(c.req.param('mint'))
  const get = createCoinGecko(c.env.COINGECKO_API_KEY, new URL(c.req.url).origin, c.executionCtx)
  const path = '/onchain/networks/solana/tokens/' + mint
  const [token, price, info, pools] = await Promise.all([
    get(path, tokenSchema, priceTtl),
    optionalNotFound(get('/onchain/simple/networks/solana/token_price/' + mint + '?include_24hr_price_change=true', priceSchema, priceTtl)),
    optionalNotFound(get(path + '/info', infoSchema, metadataTtl)),
    optionalNotFound(get(path + '/pools', poolsSchema, priceTtl)),
  ])
  const data = normalizeOnchain(mint, price, info, pools)
  const attributes = token.data.attributes
  const extra = info?.data.attributes
  const details = extra?.gt_score_details
  const honeypot = extra?.is_honeypot
  return c.json({
    mint, name: attributes.name, symbol: attributes.symbol, image: attributes.image_url ?? null,
    ...data, priceUsd: data.priceUsd ?? attributes.price_usd ?? null,
    gtScoreDetails: details ? {
      pool: details.pool ?? null, transaction: details.transaction ?? null, creation: details.creation ?? null,
      info: details.info ?? null, holders: details.holders ?? null,
    } : null,
    holderDistribution: normalizeDistribution(info),
    isHoneypot: honeypot === 'yes' || honeypot === 'no' || honeypot === 'unknown' ? honeypot : null,
    developerHoldingPct: extra?.developer_holding_percentage ?? null,
    coingeckoCoinId: extra?.coingecko_coin_id ?? null,
    categories: extra?.categories ?? [],
  })
})

tokenData.get('/:mint/ohlcv', async (c) => {
  const mint = validMint(c.req.param('mint'))
  const range = parseRange(c.req.query('range'))
  const { timeframe, aggregate, limit, ttl } = RANGES[range]
  const get = createCoinGecko(c.env.COINGECKO_API_KEY, new URL(c.req.url).origin, c.executionCtx)
  const path = `/onchain/networks/solana/tokens/${mint}/ohlcv/${timeframe}?aggregate=${aggregate}&limit=${limit}&currency=usd`
  const data = await optionalNotFound(get(path, ohlcvSchema, ttl))
  if (!data) return c.json({ range, candles: [], base: { symbol: null, name: null }, quote: { symbol: null } })
  return c.json(normalizeOhlcv(range, data))
})

tokenData.get('/:mint/activity', async (c) => {
  const mint = validMint(c.req.param('mint'))
  const get = createCoinGecko(c.env.COINGECKO_API_KEY, new URL(c.req.url).origin, c.executionCtx)
  const data = await optionalNotFound(get(`/onchain/networks/solana/tokens/${mint}/trades`, tradesSchema, 30))
  return c.json(normalizeActivity(mint, data ?? { data: [] }, Date.now()))
})

tokenData.get('/:mint/holders', async (c) => {
  const mint = validMint(c.req.param('mint'))
  const get = createCoinGecko(c.env.COINGECKO_API_KEY, new URL(c.req.url).origin, c.executionCtx)
  const path = '/onchain/networks/solana/tokens/' + mint
  const [chart, top, info] = await Promise.all([
    optionalNotFound(get(path + '/holders_chart?days=30', holdersChartSchema, metadataTtl)),
    optionalNotFound(get(path + '/top_holders', topHoldersSchema, metadataTtl)),
    optionalNotFound(get(path + '/info', infoSchema, metadataTtl)),
  ])
  if (!chart && !top && !info) throw new ApiError(404, 'holders_not_found', 'No holder data was found for this token.')
  return c.json(normalizeHolders(chart, top, info))
})
