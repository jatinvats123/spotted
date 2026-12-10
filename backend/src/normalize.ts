import type { z } from 'zod'
import { infoSchema, poolsSchema, priceSchema, searchSchema } from './coingecko'

export function normalizeSearch(data: z.infer<typeof searchSchema>) {
  const stocks = new Map<string, { id: string; company: string; ticker: string }>()
  for (const asset of data.rwas) {
    if (asset.asset_type === 'stock') {
      stocks.set(asset.id, { id: asset.id, company: asset.name, ticker: asset.symbol.toUpperCase() })
    }
  }
  return {
    stocks: [...stocks.values()],
    coins: data.coins.slice(0, 20).map(({ id, name, symbol, thumb }) => ({
      id, name, symbol, image: thumb ?? null,
    })),
  }
}

export function normalizePools(data?: z.infer<typeof poolsSchema>) {
  return (data?.data ?? []).map(({ attributes }) => ({
    address: attributes.address,
    name: attributes.name,
    liquidityUsd: attributes.reserve_in_usd ?? null,
    volume24hUsd: attributes.volume_usd?.h24 ?? null,
  })).sort((a, b) => (b.liquidityUsd ?? -1) - (a.liquidityUsd ?? -1))
}

export function normalizeOnchain(
  mint: string,
  price?: z.infer<typeof priceSchema>,
  info?: z.infer<typeof infoSchema>,
  pools?: z.infer<typeof poolsSchema>,
) {
  const prices = price?.data.attributes
  const attributes = info?.data.attributes
  const topPools = normalizePools(pools)
  return {
    priceUsd: prices?.token_prices[mint] ?? null,
    change24h: prices?.h24_price_change_percentage[mint] ?? null,
    gtScore: attributes?.gt_score ?? null,
    holders: attributes?.holders?.count ?? null,
    mintAuthority: attributes?.mint_authority ?? null,
    freezeAuthority: attributes?.freeze_authority ?? null,
    topPools,
  }
}
