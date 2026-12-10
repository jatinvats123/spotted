import { z } from 'zod'

const numericMetric = z.union([
  z.number(),
  z.string().trim().regex(/^-?\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i).transform(Number).pipe(z.number()),
]).nullish()
const metric = z.preprocess((value) => typeof value === 'string' && !value.trim() ? null : value, numericMetric)
export const lenientMetric = metric.catch(null)
export { metric }
const asset = z.object({ id: z.string(), name: z.string(), symbol: z.string(), asset_type: z.string() })
const coin = z.object({ id: z.string(), name: z.string(), symbol: z.string(), thumb: z.string().nullish() })
const token = coin.extend({
  platforms: z.record(z.string(), z.string().nullish()).nullish(),
  issuer_details: z.object({ name: z.string().nullish() }).nullish(),
})

export const searchSchema = z.object({ rwas: z.array(asset), coins: z.array(coin) })
export const stockSchema = asset.extend({ tokens: z.array(token).default([]) })
export const stockMarketsSchema = z.array(asset.extend({
  tokenized_market_data: z.object({ current_price: metric }).nullish(),
}))
export const coinMarketsSchema = z.array(z.object({
  id: z.string(),
  image: z.string().nullish(),
  current_price: metric,
  price_change_percentage_24h: metric,
}))
export const priceSchema = z.object({
  data: z.object({
    attributes: z.object({
      token_prices: z.record(z.string(), metric).default({}),
      h24_price_change_percentage: z.record(z.string(), metric).default({}),
      h24_volume_usd: z.record(z.string(), lenientMetric).nullish().catch(null),
      market_cap_usd: z.record(z.string(), lenientMetric).nullish().catch(null),
      total_reserve_in_usd: z.record(z.string(), lenientMetric).nullish().catch(null),
    }),
  }),
})
export const tokenSchema = z.object({
  data: z.object({
    attributes: z.object({
      name: z.string(),
      symbol: z.string(),
      image_url: z.string().nullish(),
      price_usd: metric,
    }),
  }),
})
export const infoSchema = z.object({
  data: z.object({
    attributes: z.object({
      gt_score: metric,
      gt_score_details: z.object({
        pool: lenientMetric, transaction: lenientMetric, creation: lenientMetric, info: lenientMetric, holders: lenientMetric,
      }).nullish().catch(null),
      holders: z.object({
        count: metric,
        distribution_percentage: z.object({
          top_10: lenientMetric, '11_20': lenientMetric, '21_40': lenientMetric, rest: lenientMetric,
        }).nullish().catch(null),
      }).nullish(),
      mint_authority: z.string().nullish(),
      freeze_authority: z.string().nullish(),
      is_honeypot: z.string().nullish().catch(null),
      developer_holding_percentage: lenientMetric,
      coingecko_coin_id: z.string().nullish().catch(null),
      categories: z.array(z.string()).nullish().catch(null),
    }),
  }),
})
export const poolsSchema = z.object({
  data: z.array(z.object({
    attributes: z.object({
      address: z.string(),
      name: z.string(),
      reserve_in_usd: metric,
      volume_usd: z.object({ h24: metric }).nullish(),
    }),
  })),
})
export const chartSchema = z.object({ tokenized_prices: z.array(z.tuple([z.number(), z.number()])) })
export const mintPattern = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/

export class ApiError extends Error {
  constructor(readonly status: 400 | 404 | 429 | 502 | 503 | 504, readonly code: string, message: string) {
    super(message)
  }
}

export function createCoinGecko(key: string | undefined, origin: string, context: Pick<ExecutionContext, 'waitUntil'>) {
  return async function get<T>(path: string, schema: z.ZodType<T>, ttl: number): Promise<T> {
    if (!key) throw new ApiError(503, 'unconfigured', 'Market data is temporarily unavailable.')

    const cacheKey = new Request(new URL('/.cache/coingecko' + path, origin))
    const cache = caches.default
    const cached = await cache.match(cacheKey)
    if (cached) {
      const result = schema.safeParse(await cached.json())
      if (result.success) return result.data
    }

    let response: Response
    try {
      response = await fetch('https://pro-api.coingecko.com/api/v3' + path, {
        headers: { 'x-cg-pro-api-key': key, Accept: 'application/json' },
        signal: AbortSignal.timeout(8000),
      })
    } catch (error) {
      if (error instanceof Error && error.name === 'TimeoutError') {
        throw new ApiError(504, 'upstream_timeout', 'Market data took too long to respond.')
      }
      throw new ApiError(502, 'upstream_unavailable', 'Could not reach the market data provider.')
    }
    if (response.status === 404) throw new ApiError(404, 'not_found', 'No market data was found.')
    if (response.status === 429) throw new ApiError(503, 'upstream_busy', 'Market data is busy. Try again shortly.')
    if (response.status === 401 || response.status === 403) {
      throw new ApiError(503, 'upstream_access', 'Market data is temporarily unavailable.')
    }
    if (!response.ok) throw new ApiError(502, 'upstream_error', 'The market data provider returned an error.')

    const raw: unknown = await response.json().catch(() => null)
    const result = schema.safeParse(raw)
    if (!result.success) throw new ApiError(502, 'upstream_format', 'The market data response could not be read.')
    context.waitUntil(cache.put(cacheKey, Response.json(raw, {
      headers: { 'Cache-Control': 'public, max-age=' + ttl },
    })).catch(() => undefined))
    return result.data
  }
}

export async function optionalNotFound<T>(request: Promise<T>): Promise<T | undefined> {
  try {
    return await request
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return undefined
    throw error
  }
}
