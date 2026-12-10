import { Hono, type MiddlewareHandler } from 'hono'
import { ApiError, chartSchema, createCoinGecko, infoSchema, mintPattern, optionalNotFound, poolsSchema, priceSchema, searchSchema, tokenSchema } from './coingecko'
import { normalizeOnchain, normalizeSearch } from './normalize'
import { cacheControlFor } from './cache-control'
import { collection } from './collection'
import { buildStock, metadataTtl, params, priceTtl, stockId } from './stock'
import { swap } from './swap'
import { vision, type VisionBindings } from './vision'

type Limiter = { limit(input: { key: string }): Promise<{ success: boolean }> }

type Bindings = VisionBindings & {
  COINGECKO_API_KEY?: string
  JUPITER_API_KEY?: string
  REQUEST_LIMIT: Limiter
  SWAP_LIMIT: Limiter
  SPOTTED_KV: KVNamespace
}

const app = new Hono<{ Bindings: Bindings }>()
const chartTtl = 600

function validQuery(value: string | undefined) {
  const query = value?.trim()
  if (!query || query.length > 80) throw new ApiError(400, 'invalid_query', 'Enter a query up to 80 characters.')
  return query
}

app.use('*', async (c, next) => {
  await next()
  c.res.headers.set('Cache-Control', cacheControlFor(c.req.path, c.res.status))
})

app.get('/health', (c) => c.json({ status: 'ok' }))

function limitWith(binding: 'REQUEST_LIMIT' | 'SWAP_LIMIT'): MiddlewareHandler<{ Bindings: Bindings }> {
  return async (c, next) => {
    const key = c.req.header('CF-Connecting-IP') ?? 'local'
    const { success } = await c.env[binding].limit({ key })
    if (!success) {
      c.header('Retry-After', '60')
      throw new ApiError(429, 'rate_limited', 'Too many requests. Try again in a minute.')
    }
    await next()
  }
}

app.use('/v1/*', limitWith('REQUEST_LIMIT'))
app.use('/v1/swap/*', limitWith('SWAP_LIMIT'))

app.get('/v1/search', async (c) => {
  const query = validQuery(c.req.query('q'))
  const get = createCoinGecko(c.env.COINGECKO_API_KEY, new URL(c.req.url).origin, c.executionCtx)
  const result = await get('/search' + params({ query }), searchSchema, metadataTtl)
  return c.json(normalizeSearch(result))
})

app.get('/v1/stock/:query', async (c) => {
  const query = validQuery(c.req.param('query'))
  const get = createCoinGecko(c.env.COINGECKO_API_KEY, new URL(c.req.url).origin, c.executionCtx)
  return c.json(await buildStock(get, query))
})

app.get('/v1/onchain/token/:mint', async (c) => {
  const mint = c.req.param('mint')
  if (!mintPattern.test(mint)) throw new ApiError(400, 'invalid_mint', 'Enter a valid Solana mint address.')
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
  return c.json({
    mint, name: attributes.name, symbol: attributes.symbol, image: attributes.image_url ?? null,
    ...data, priceUsd: data.priceUsd ?? attributes.price_usd ?? null,
  })
})

app.get('/v1/rwa/:id/chart', async (c) => {
  const id = c.req.param('id')
  const days = Number(c.req.query('days') ?? '7')
  if (!stockId.test(id) || !Number.isInteger(days) || days < 1 || days > 90) {
    throw new ApiError(400, 'invalid_chart', 'Enter an asset ID and a day count from 1 to 90.')
  }
  const get = createCoinGecko(c.env.COINGECKO_API_KEY, new URL(c.req.url).origin, c.executionCtx)
  const chart = await get('/rwas/' + id + '/market_chart' + params({ days: String(days) }), chartSchema, chartTtl)
  return c.json(chart.tokenized_prices)
})

app.route('/v1/swap', swap)
app.route('/v1/collection', collection)
app.route('/v1/vision', vision)

app.notFound((c) => c.json({ error: { code: 'not_found', message: 'This route was not found.' } }, 404))
app.onError((error, c) => {
  if (error instanceof ApiError) return c.json({ error: { code: error.code, message: error.message } }, error.status)
  return c.json({ error: { code: 'internal_error', message: 'Something went wrong. Try again shortly.' } }, 500)
})

export default app
