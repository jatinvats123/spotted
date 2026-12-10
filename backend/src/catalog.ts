import { Hono } from 'hono'
import { z } from 'zod'
import { coinMarketsSchema, createCoinGecko, mintPattern, optionalNotFound, priceSchema, stockSchema } from './coingecko'

/**
 * Discover: a KV catalog of stocks with a liquid Solana version (rebuilt by cron every 6 hours),
 * joined with live GeckoTerminal prices on each request.
 */

type Get = ReturnType<typeof createCoinGecko>
type Bindings = { COINGECKO_API_KEY?: string; SPOTTED_KV: KVNamespace }

/** Stocks with a buyable Solana version (docs/PHASE2_NOTES.md coverage run). */
export const CATALOG_IDS = [
  'apple', 'tesla', 'nvidia', 'amazon', 'microsoft', 'alphabet-class-a', 'meta-platforms', 'mcdonald-s', 'coca-cola', 'nike',
  'costco', 'coinbase', 'microstrategy', 'amd', 'intel', 'johnson-johnson', 'robinhood-markets', 'palantir-technologies',
  'shopify', 'circle-internet-group',
] as const

export const CATALOG_KEY = 'catalog:v1'
const BUILDING_KEY = 'catalog:building'
export const MIN_SOLANA_LIQUIDITY_USD = 25_000
const MINTS_PER_CALL = 30
const fullPriceQuery = '?include_24hr_price_change=true&include_total_reserve_in_usd=true&include_24hr_vol=true&include_market_cap=true'

export const catalogItemSchema = z.object({
  rwaId: z.string(),
  company: z.string(),
  ticker: z.string(),
  tokenId: z.string(),
  symbol: z.string(),
  mint: z.string(),
  issuer: z.string().nullable(),
  image: z.string().nullable(),
})
export type CatalogItem = z.infer<typeof catalogItemSchema>
export const catalogSchema = z.object({ builtAt: z.number(), items: z.array(catalogItemSchema) })
export type Catalog = z.infer<typeof catalogSchema>

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

function chunks<T>(values: T[], size: number) {
  const out: T[][] = []
  for (let i = 0; i < values.length; i += size) out.push(values.slice(i, i + size))
  return out
}

type PriceData = z.infer<typeof priceSchema>['data']['attributes']

/** One batched simple-price call per 30 mints; the merged attribute maps. */
export async function fetchPrices(get: Get, mints: string[], ttl: number): Promise<PriceData> {
  const merged: PriceData = {
    token_prices: {}, h24_price_change_percentage: {}, h24_volume_usd: {}, market_cap_usd: {}, total_reserve_in_usd: {},
  }
  for (const group of chunks(mints, MINTS_PER_CALL)) {
    const data = await optionalNotFound(get('/onchain/simple/networks/solana/token_price/' + group.join(',') + fullPriceQuery, priceSchema, ttl))
    const a = data?.data.attributes
    if (!a) continue
    Object.assign(merged.token_prices, a.token_prices)
    Object.assign(merged.h24_price_change_percentage, a.h24_price_change_percentage)
    Object.assign(merged.h24_volume_usd!, a.h24_volume_usd ?? {})
    Object.assign(merged.market_cap_usd!, a.market_cap_usd ?? {})
    Object.assign(merged.total_reserve_in_usd!, a.total_reserve_in_usd ?? {})
  }
  return merged
}

export async function buildCatalog(env: { SPOTTED_KV: KVNamespace }, get: Get, options: { delayMs?: number; nowMs?: number } = {}): Promise<Catalog | null> {
  const delayMs = options.delayMs ?? 150
  type Candidate = { rwaId: string; company: string; ticker: string; tokenId: string; symbol: string; mint: string; issuer: string | null }
  const byStock = new Map<string, Candidate[]>()
  for (const [i, id] of CATALOG_IDS.entries()) {
    if (i > 0 && delayMs) await sleep(delayMs)
    const stock = await get('/rwas/' + id + '?tokens=true', stockSchema, 86400).catch(() => null)
    if (!stock) continue
    const candidates: Candidate[] = []
    for (const token of stock.tokens) {
      const mint = token.platforms?.solana
      if (!mint || !mintPattern.test(mint)) continue
      candidates.push({
        rwaId: stock.id, company: stock.name, ticker: stock.symbol.toUpperCase(), tokenId: token.id,
        symbol: token.symbol.toUpperCase(), mint, issuer: token.issuer_details?.name ?? null,
      })
    }
    if (candidates.length) byStock.set(stock.id, candidates)
  }

  const mints = [...new Set([...byStock.values()].flat().map((c) => c.mint))]
  if (!mints.length) return null
  const prices = await fetchPrices(get, mints, 600)
  const liquidity = prices.total_reserve_in_usd ?? {}

  const best: Candidate[] = []
  for (const candidates of byStock.values()) {
    const ranked = candidates
      .map((c) => ({ c, liq: liquidity[c.mint] ?? 0 }))
      .filter(({ liq }) => liq >= MIN_SOLANA_LIQUIDITY_USD)
      .sort((a, b) => b.liq - a.liq)
    if (ranked[0]) best.push(ranked[0].c)
  }
  if (!best.length) return null

  const images = new Map<string, string | null>()
  const markets = await get('/coins/markets?vs_currency=usd&ids=' + best.map((b) => b.tokenId).join(',') + '&per_page=250', coinMarketsSchema, 86400).catch(() => [])
  for (const m of markets) images.set(m.id, m.image ?? null)

  const catalog: Catalog = {
    builtAt: options.nowMs ?? Date.now(),
    items: best.map((b) => ({ ...b, image: images.get(b.tokenId) ?? null })),
  }
  await env.SPOTTED_KV.put(CATALOG_KEY, JSON.stringify(catalog))
  return catalog
}

export async function readCatalog(kv: KVNamespace): Promise<Catalog | null> {
  try {
    const parsed = catalogSchema.safeParse(await kv.get(CATALOG_KEY, 'json'))
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}

export const globalSchema = z.object({
  data: z.object({
    fear_and_greed_index: z.object({ value: z.coerce.number(), sentiment: z.string() }).nullish().catch(null),
  }),
})

export function moodLabel(sentiment: string) {
  const words = sentiment.replace(/[_-]+/g, ' ').trim().toLowerCase()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

export function normalizeDiscover(catalog: Catalog, prices: PriceData, global: z.infer<typeof globalSchema> | null, nowMs: number) {
  const items = catalog.items.map((item) => ({
    ...item,
    priceUsd: prices.token_prices[item.mint] ?? null,
    change24h: prices.h24_price_change_percentage[item.mint] ?? null,
    volume24hUsd: prices.h24_volume_usd?.[item.mint] ?? null,
    liquidityUsd: prices.total_reserve_in_usd?.[item.mint] ?? null,
    marketCapUsd: prices.market_cap_usd?.[item.mint] ?? null,
  }))
  type Item = (typeof items)[number]
  const top = (filter: (i: Item) => boolean, score: (i: Item) => number) => items.filter(filter).sort((a, b) => score(b) - score(a)).slice(0, 5)
  const fg = global?.data.fear_and_greed_index
  return {
    asOf: new Date(nowMs).toISOString(),
    catalogBuiltAt: new Date(catalog.builtAt).toISOString(),
    items,
    gainers: top((i) => (i.change24h ?? 0) > 0, (i) => i.change24h ?? 0),
    losers: top((i) => (i.change24h ?? 0) < 0, (i) => -(i.change24h ?? 0)),
    mostTraded: top((i) => i.volume24hUsd != null, (i) => i.volume24hUsd ?? 0),
    mostLiquid: top((i) => i.liquidityUsd != null, (i) => i.liquidityUsd ?? 0),
    mood: fg ? { value: fg.value, label: moodLabel(fg.sentiment) } : null,
  }
}

export const discover = new Hono<{ Bindings: Bindings }>()

discover.get('/', async (c) => {
  const get = createCoinGecko(c.env.COINGECKO_API_KEY, new URL(c.req.url).origin, c.executionCtx)
  const catalog = await readCatalog(c.env.SPOTTED_KV)
  if (!catalog) {
    // One build at a time: a short-lived marker stops every cold request from starting its own.
    const building = await c.env.SPOTTED_KV.get(BUILDING_KEY).catch(() => null)
    if (!building) {
      await c.env.SPOTTED_KV.put(BUILDING_KEY, '1', { expirationTtl: 60 }).catch(() => undefined)
      c.executionCtx.waitUntil(buildCatalog(c.env, get).catch(() => null))
    }
    c.header('Cache-Control', 'no-store')
    return c.json({ catalogPending: true, items: [] })
  }
  const [prices, global] = await Promise.all([
    fetchPrices(get, catalog.items.map((i) => i.mint), 60),
    get('/global', globalSchema, 600).catch(() => null),
  ])
  return c.json(normalizeDiscover(catalog, prices, global, Date.now()))
})
