import {
  ApiError, coinMarketsSchema, type createCoinGecko, infoSchema, mintPattern, optionalNotFound, poolsSchema,
  priceSchema, searchSchema, stockMarketsSchema, stockSchema,
} from './coingecko'
import { derivativesSchema, perpReference, premiumPct, verdict, type PerpSource } from './fair-price'
import { normalizeOnchain, normalizeSearch } from './normalize'

type Get = ReturnType<typeof createCoinGecko>

export const priceTtl = 60
export const metadataTtl = 3600
export const stockId = /^[a-z0-9][a-z0-9-]{0,79}$/

export function params(query: Record<string, string>) {
  return '?' + new URLSearchParams(query).toString()
}

/** Every tokenized version of one company's stock, with Solana pool data where a mint exists. */
export type FairPrice = {
  perpIndex: number | null
  tokenizedMarket: number | null
  reference: number | null
  referenceKind: 'perp_index' | 'tokenized_market' | null
  fundingRate: number | null
  sources: PerpSource[]
  asOf: string
}

export async function buildStock(get: Get, query: string, nowMs = Date.now()) {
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
  const [markets, coins, onchainPrices, derivatives] = await Promise.all([
    get('/rwas/markets' + params({ ids: stock.id }), stockMarketsSchema, priceTtl),
    tokens.length ? get('/coins/markets' + params({ vs_currency: 'usd', ids: tokens.map((t) => t.id).join(','), per_page: '250' }), coinMarketsSchema, priceTtl) : [],
    mints.length ? optionalNotFound(get('/onchain/simple/networks/solana/token_price/' + mints.join(',') + '?include_24hr_price_change=true', priceSchema, priceTtl)) : undefined,
    // A derivatives failure must never break the stock route.
    optionalNotFound(get('/derivatives?rwa_ids=' + encodeURIComponent(stock.id), derivativesSchema, priceTtl)).catch(() => null),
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
  const tokenizedMarket = markets[0]?.tokenized_market_data?.current_price ?? null
  const perp = derivatives ? perpReference(derivatives, stock.id, nowMs / 1000) : null
  const reference = perp?.price ?? tokenizedMarket
  const fair: FairPrice = {
    perpIndex: perp?.price ?? null,
    tokenizedMarket,
    reference,
    referenceKind: perp ? 'perp_index' : tokenizedMarket !== null ? 'tokenized_market' : null,
    fundingRate: perp?.fundingRate ?? null,
    sources: perp?.sources ?? [],
    asOf: new Date(nowMs).toISOString(),
  }

  return {
    company: stock.name,
    ticker: stock.symbol.toUpperCase(),
    referencePrice: fair.reference,
    referencePriceKind: fair.referenceKind,
    fair,
    versions: tokens.map((token) => {
      const market = marketById.get(token.id)
      const mint = token.platforms?.solana
      const solanaMint = mint && mintPattern.test(mint) ? mint : null
      const data = solanaMint ? solanaByMint.get(solanaMint) : undefined
      const pool = data?.topPools[0]
      const priceUsd = data?.priceUsd ?? market?.current_price ?? null
      const premium = premiumPct(priceUsd, fair.reference)
      return {
        rwaId: stock.id,
        tokenId: token.id,
        issuer: token.issuer_details?.name ?? null,
        symbol: token.symbol.toUpperCase(),
        name: token.name.replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim(),
        image: market?.image ?? null,
        solanaMint,
        priceUsd,
        priceSource: data?.priceUsd != null ? 'geckoterminal' as const : priceUsd === null ? null : 'coingecko' as const,
        change24h: data?.priceUsd != null ? data.change24h : market?.price_change_percentage_24h ?? null,
        liquidityUsd: pool?.liquidityUsd ?? null,
        volume24hUsd: pool?.volume24hUsd ?? null,
        gtScore: data?.gtScore ?? null,
        holders: data?.holders ?? null,
        premiumPct: premium,
        verdict: verdict(premium),
      }
    }),
  }
}
