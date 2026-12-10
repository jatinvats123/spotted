import { Hono } from 'hono'
import type { z } from 'zod'
import { ApiError, createCoinGecko, mintPattern, optionalNotFound, priceSchema } from './coingecko'

/** Live prices for the user's collection: one batched CoinGecko onchain call for every spotted mint. */

type Bindings = { COINGECKO_API_KEY?: string }

export const MAX_COLLECTION_MINTS = 30
const priceTtl = 60

export function parseMints(raw: string | undefined): string[] {
  const mints = [...new Set((raw ?? '').split(',').map((value) => value.trim()).filter(Boolean))]
  if (mints.length === 0) throw new ApiError(400, 'invalid_mints', 'Send at least one token address.')
  if (mints.length > MAX_COLLECTION_MINTS) {
    throw new ApiError(400, 'invalid_mints', `Send at most ${MAX_COLLECTION_MINTS} token addresses.`)
  }
  if (!mints.every((mint) => mintPattern.test(mint))) throw new ApiError(400, 'invalid_mints', 'One of the token addresses is not valid.')
  return mints
}

export type CollectionPrice = { priceUsd: number | null; change24h: number | null }

export function normalizePrices(mints: string[], data: z.infer<typeof priceSchema> | undefined): Record<string, CollectionPrice> {
  const prices = data?.data.attributes.token_prices ?? {}
  const changes = data?.data.attributes.h24_price_change_percentage ?? {}
  return Object.fromEntries(mints.map((mint) => {
    const priceUsd = prices[mint]
    const change24h = changes[mint]
    return [mint, {
      priceUsd: typeof priceUsd === 'number' && priceUsd > 0 ? priceUsd : null,
      change24h: typeof change24h === 'number' ? change24h : null,
    }]
  }))
}

export const collection = new Hono<{ Bindings: Bindings }>()

collection.get('/prices', async (c) => {
  const mints = parseMints(c.req.query('mints'))
  const get = createCoinGecko(c.env.COINGECKO_API_KEY, new URL(c.req.url).origin, c.executionCtx)
  // Sorted so the same set of mints always hits the same cache entry.
  const path = `/onchain/simple/networks/solana/token_price/${[...mints].sort().join(',')}?include_24hr_price_change=true`
  const data = await optionalNotFound(get(path, priceSchema, priceTtl))
  return c.json({ prices: normalizePrices(mints, data), source: 'geckoterminal' })
})
