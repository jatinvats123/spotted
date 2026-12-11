import { Hono } from 'hono'
import { z } from 'zod'
import { ApiError, createCoinGecko } from './coingecko'

/** Issuer profile for the stock screen: name, logo and how many tokenized assets CoinGecko lists for it. */

type Bindings = { COINGECKO_API_KEY?: string }

const ISSUER_TTL = 86_400

export const issuersListSchema = z.array(z.object({ id: z.string(), name: z.string() }))

export const issuerSchema = z.object({
  id: z.string(),
  name: z.string(),
  image: z.object({ thumb: z.string().nullish(), small: z.string().nullish(), large: z.string().nullish() }).nullish().catch(null),
  tokens: z.array(z.unknown()).nullish().catch(null),
})

const normalizeName = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, '')

/** Finds an issuer id from a token's `issuer_details.name` (e.g. "xStocks" → "xstocks-ecosystem"). */
export function findIssuerId(list: z.infer<typeof issuersListSchema>, name: string): string | null {
  const wanted = normalizeName(name)
  if (!wanted) return null
  const byName = list.find((issuer) => normalizeName(issuer.name) === wanted)
  if (byName) return byName.id
  const byId = list.find((issuer) => normalizeName(issuer.id.replace(/-ecosystem$/, '')) === wanted)
  return byId?.id ?? null
}

export function normalizeIssuer(data: z.infer<typeof issuerSchema>) {
  return {
    id: data.id,
    name: data.name,
    image: data.image?.large ?? data.image?.small ?? data.image?.thumb ?? null,
    tokenCount: Array.isArray(data.tokens) ? data.tokens.length : null,
  }
}

export const issuer = new Hono<{ Bindings: Bindings }>()

issuer.get('/', async (c) => {
  const name = c.req.query('name')?.trim() ?? ''
  if (!name || name.length > 80) throw new ApiError(400, 'invalid_issuer', 'Enter an issuer name up to 80 characters.')
  const get = createCoinGecko(c.env.COINGECKO_API_KEY, new URL(c.req.url).origin, c.executionCtx)
  const list = await get('/rwas/issuers/list', issuersListSchema, ISSUER_TTL)
  const id = findIssuerId(list, name)
  if (!id) throw new ApiError(404, 'issuer_not_found', 'CoinGecko has no profile for this issuer.')
  const data = await get('/rwas/issuers/' + encodeURIComponent(id), issuerSchema, ISSUER_TTL)
  return c.json(normalizeIssuer(data))
})
