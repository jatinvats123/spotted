import { Hono } from 'hono'
import {
  ApiError, chartSchema, coinMarketsSchema, createCoinGecko, infoSchema, mintPattern,
  optionalNotFound, poolsSchema, priceSchema, searchSchema, stockMarketsSchema, stockSchema, tokenSchema,
} from './coingecko'
import { normalizeOnchain, normalizeSearch } from './normalize'
import { collection } from './collection'
import { swap } from './swap'

import { vision, type VisionBindings } from './vision'

type Bindings = VisionBindings & {
  COINGECKO_API_KEY?: string
  JUPITER_API_KEY?: string
  REQUEST_LIMIT: { limit(input: { key: string }): Promise<{ success: boolean }> }
}

const app = new Hono<{ Bindings: Bindings }>()
const priceTtl = 60
const metadataTtl = 3600
const chartTtl = 600
const stockId = /^[a-z0-9][a-z0-9-]{0,79}$/

function params(query: Record<string, string>) {
  return '?' + new URLSearchParams(query).toString()
}

function validQuery(value: string | undefined) {
  const query = value?.trim()
  if (!query || query.length > 80) throw new ApiError(400, 'invalid_query', 'Enter a query up to 80 characters.')
  return query
}

app.get('/health', (c) => c.json({ status: 'ok' }))

app.use('/v1/*', async (c, next) => {
  const key = c.req.header('CF-Connecting-IP') ?? 'local'
  const { success } = await c.env.REQUEST_LIMIT.limit({ key })
  if (!success) {
    c.header('Retry-After', '60')
    throw new ApiError(429, 'rate_limited', 'Too many requests. Try again in a minute.')
  }
  await next()
})

app.get('/v1/search', async (c) => {
  const query = validQuery(c.req.query('q'))
  const get = createCoinGecko(c.env.COINGECKO_API_KEY, new URL(c.req.url).origin, c.executionCtx)
  const result = await get('/search' + params({ query }), searchSchema, metadataTtl)
  return c.json(normalizeSearch(result))
})

app.get('/v1/stock/:query', async (c) => {
  const query = validQuery(c.req.param('query'))
  const get = createCoinGecko(c.env.COINGECKO_API_KEY, new URL(c.req.url).origin, c.executionCtx)
  const slug = query.toLowerCase()
  const getStock = (id: string) => get('/rwas/' + encodeURIComponent(id) + '?tokens=true', stockSchema, metadataTtl)
  let stock = stockId.test(slug) ? await optionalNotFound(getStock(slug)) : undefined
  if (!stock) {
    const hits = normalizeSearch(await get('/search' + params({ query }), searchSchema, metadataTtl)).stocks
    const hit = hits.find((value) => [value.id, value.company, value.ticker].some((v) => v.toLowerCase() === slug)) ?? hits[0]
    if (!hit) throw new ApiError(404, 'stock_not_found', 'No matching stock was found.')
    stock = await getStock(hit.id)
  }
  if (stock.asset_type !== 'stock') throw new ApiError(404, 'stock_not_found', 'No matching stock was found.')

  const tokens = stock.tokens
  const mints = [...new Set(tokens.map((t) => t.platforms?.solana).filter((mint): mint is string => !!mint && mintPattern.test(mint)))]
  const [markets, coins, onchainPrices] = await Promise.all([
    get('/rwas/markets' + params({ ids: stock.id }), stockMarketsSchema, priceTtl),
    tokens.length ? get('/coins/markets' + params({ vs_currency: 'usd', ids: tokens.map((t) => t.id).join(','), per_page: '250' }), coinMarketsSchema, priceTtl) : [],
    mints.length ? optionalNotFound(get('/onchain/simple/networks/solana/token_price/' + mints.join(',') + '?include_24hr_price_change=true', priceSchema, priceTtl)) : undefined,
  ])
  const marketById = new Map(coins.map((coin) => [coin.id, coin]))
  const solanaByMint = new Map(await Promise.all(mints.map(async (mint) => {
    const path = '/onchain/networks/solana/tokens/' + mint
    const [info, pools] = await Promise.all([
      optionalNotFound(get(path + '/info', infoSchema, metadataTtl)),
      optionalNotFound(get(path + '/pools', poolsSchema, priceTtl)),
    ])
    return [mint, normalizeOnchain(mint, onchainPrices, info, pools)] as const
  })))
  const referencePrice = markets[0]?.tokenized_market_data?.current_price ?? null

  return c.json({
    company: stock.name,
    ticker: stock.symbol.toUpperCase(),
    referencePrice,
    referencePriceKind: referencePrice === null ? null : 'tokenized_market',
    versions: tokens.map((token) => {
      const market = marketById.get(token.id)
      const mint = token.platforms?.solana
      const solanaMint = mint && mintPattern.test(mint) ? mint : null
      const data = solanaMint ? solanaByMint.get(solanaMint) : undefined
      const pool = data?.topPools[0]
      const priceUsd = data?.priceUsd ?? market?.current_price ?? null
      return {
        rwaId: stock.id,
        tokenId: token.id,
        issuer: token.issuer_details?.name ?? null,
        symbol: token.symbol.toUpperCase(),
        name: token.name.replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim(),
        image: market?.image ?? null,
        solanaMint,
        priceUsd,
        priceSource: data?.priceUsd != null ? 'geckoterminal' : priceUsd === null ? null : 'coingecko',
        change24h: data?.priceUsd != null ? data.change24h : market?.price_change_percentage_24h ?? null,
        liquidityUsd: pool?.liquidityUsd ?? null,
        volume24hUsd: pool?.volume24hUsd ?? null,
        gtScore: data?.gtScore ?? null,
        holders: data?.holders ?? null,
      }
    }),
  })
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
