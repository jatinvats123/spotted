import { z } from 'zod'
import type { createCoinGecko } from './coingecko'

/** Which CoinGecko coin ids are tokenized stocks, with their images. Rebuilt daily into KV. */

type Get = ReturnType<typeof createCoinGecko>
export type StockCoin = { image: string | null; name: string; symbol: string }

export const STOCK_COINS_KEY = 'stock-coins:v1'
export const STOCK_COINS_MAX_AGE_MS = 24 * 3600 * 1000
const MAX_PAGES = 8
const PER_PAGE = 250

const pageSchema = z.array(z.object({
  id: z.string(),
  name: z.string().nullish(),
  symbol: z.string().nullish(),
  image: z.string().nullish(),
}).nullable().catch(null))

const storedSchema = z.object({
  builtAt: z.number(),
  coins: z.record(z.string(), z.object({ image: z.string().nullable(), name: z.string(), symbol: z.string() })),
})
type Stored = z.infer<typeof storedSchema>

async function readStored(kv: KVNamespace): Promise<Stored | null> {
  try {
    const parsed = storedSchema.safeParse(await kv.get(STOCK_COINS_KEY, 'json'))
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}

export async function rebuildStockCoins(kv: KVNamespace, get: Get, nowMs = Date.now()): Promise<Stored> {
  const coins: Stored['coins'] = {}
  for (let page = 1; page <= MAX_PAGES; page++) {
    const items = await get(
      `/coins/markets?vs_currency=usd&category=tokenized-stock&per_page=${PER_PAGE}&page=${page}`, pageSchema, 3600,
    )
    for (const item of items) {
      if (item) coins[item.id] = { image: item.image ?? null, name: item.name ?? item.id, symbol: (item.symbol ?? '').toUpperCase() }
    }
    if (items.length < PER_PAGE) break
  }
  const stored = { builtAt: nowMs, coins }
  if (Object.keys(coins).length) await kv.put(STOCK_COINS_KEY, JSON.stringify(stored), { expirationTtl: 172800 })
  return stored
}

/** Never throws: falls back to the last stored map, then to an empty map. */
export async function getStockCoins(env: { SPOTTED_KV: KVNamespace }, get: Get, options: { force?: boolean; nowMs?: number } = {}) {
  const nowMs = options.nowMs ?? Date.now()
  const stored = await readStored(env.SPOTTED_KV)
  let result = stored
  if (options.force || !stored || nowMs - stored.builtAt > STOCK_COINS_MAX_AGE_MS) {
    try {
      const rebuilt = await rebuildStockCoins(env.SPOTTED_KV, get, nowMs)
      if (Object.keys(rebuilt.coins).length) result = rebuilt
    } catch {
      // Keep whatever KV had.
    }
  }
  return new Map<string, StockCoin>(Object.entries(result?.coins ?? {}))
}
