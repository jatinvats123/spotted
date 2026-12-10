import { Hono } from 'hono'
import { z } from 'zod'
import { createCoinGecko } from './coingecko'

/** Local-currency rates: the USDC price in each supported currency, from CoinGecko. */

type Bindings = { COINGECKO_API_KEY?: string }

export const FX_CURRENCIES = [
  'usd', 'eur', 'gbp', 'inr', 'ngn', 'brl', 'idr', 'php', 'vnd', 'try', 'jpy', 'krw', 'aud', 'cad', 'sgd', 'aed', 'mxn', 'zar', 'pkr', 'thb',
] as const

export const fxSchema = z.object({ 'usd-coin': z.record(z.string(), z.number().nullable().catch(null)) })

export function normalizeFx(data: z.infer<typeof fxSchema>, nowMs: number) {
  const rates: Record<string, number> = {}
  for (const code of FX_CURRENCIES) {
    const value = data['usd-coin'][code]
    if (typeof value === 'number' && value > 0) rates[code.toUpperCase()] = value
  }
  return { base: 'USD' as const, rates, source: 'coingecko-usdc' as const, asOf: new Date(nowMs).toISOString() }
}

export const fx = new Hono<{ Bindings: Bindings }>()

fx.get('/', async (c) => {
  const get = createCoinGecko(c.env.COINGECKO_API_KEY, new URL(c.req.url).origin, c.executionCtx)
  const data = await get('/simple/price?ids=usd-coin&vs_currencies=' + FX_CURRENCIES.join(','), fxSchema, 600)
  return c.json(normalizeFx(data, Date.now()))
})
