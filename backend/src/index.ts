import { Hono, type MiddlewareHandler } from 'hono'
import { ApiError, chartSchema, createCoinGecko, searchSchema } from './coingecko'
import { normalizeSearch } from './normalize'
import { buildCatalog, discover } from './catalog'
import { fx } from './fx'
import { issuer } from './issuer'
import { getStockCoins } from './stock-coins'
import { tokenData } from './token-data'
import { wallet } from './wallet'
import { cacheControlFor } from './cache-control'
import { collection } from './collection'
import { buildStock, metadataTtl, params, stockId } from './stock'
import { swap } from './swap'
import { signatureStatus, type SignatureBindings } from './signature'
import { assetLinks } from './assetlinks'
import { vision, type VisionBindings } from './vision'

type Limiter = { limit(input: { key: string }): Promise<{ success: boolean }> }

type Bindings = VisionBindings & SignatureBindings & {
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
  // Keep any explicit policy set by the route.
  if (c.res.headers.has('Cache-Control')) return
  c.res.headers.set('Cache-Control', cacheControlFor(c.req.path, c.res.status, new URL(c.req.url).searchParams))
})

app.get('/health', (c) => c.json({ status: 'ok' }))
app.get('/.well-known/assetlinks.json', (c) => c.json(assetLinks, 200, { 'Cache-Control': 'public, max-age=3600' }))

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
app.route('/v1/solana', signatureStatus)
app.route('/v1/collection', collection)
app.route('/v1/vision', vision)
app.route('/v1/onchain/token', tokenData)
app.route('/v1/wallet', wallet)
app.route('/v1/fx', fx)
app.route('/v1/issuer', issuer)
app.route('/v1/discover', discover)

app.notFound((c) => c.json({ error: { code: 'not_found', message: 'This route was not found.' } }, 404))
app.onError((error, c) => {
  if (error instanceof ApiError) return c.json({ error: { code: error.code, message: error.message } }, error.status)
  return c.json({ error: { code: 'internal_error', message: 'Something went wrong. Try again shortly.' } }, 500)
})

/** Cron (every 6 hours): rebuild the Discover catalog and the tokenized-stock coin index. */
const CRON_ORIGIN = 'https://spotted-api.spotted-worker.workers.dev'

export async function scheduled(_controller: ScheduledController, env: Bindings, ctx: ExecutionContext) {
  const get = createCoinGecko(env.COINGECKO_API_KEY, CRON_ORIGIN, ctx)
  ctx.waitUntil(Promise.allSettled([
    buildCatalog(env, get),
    getStockCoins(env, get, { force: true }),
  ]))
}

export { app }
export default { fetch: app.fetch, scheduled }
