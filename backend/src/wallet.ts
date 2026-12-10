import { Hono } from 'hono'
import { z } from 'zod'
import { ApiError, createCoinGecko, lenientMetric, metric, mintPattern } from './coingecko'
import { getStockCoins, type StockCoin } from './stock-coins'

/** A wallet's Solana holdings with value and PnL from CoinGecko onchain. Mounted at /v1/wallet. */

type Bindings = { COINGECKO_API_KEY?: string; SPOTTED_KV: KVNamespace }

export const balancesSchema = z.object({
  data: z.object({
    attributes: z.object({
      total_value_usd: metric,
      balances: z.array(z.object({
        address: z.string(),
        name: z.string().nullish(),
        symbol: z.string().nullish(),
        decimals: z.number().nullish().catch(null),
        coingecko_coin_id: z.string().nullish(),
        balance: lenientMetric,
        balance_raw: z.string().nullish().catch(null),
        price_usd: lenientMetric,
        value_usd: lenientMetric,
        h24_price_change_percentage: lenientMetric,
        total_reserve_in_usd: lenientMetric,
      }).nullable().catch(null)).default([]),
    }),
  }),
})

export const pnlSchema = z.object({
  data: z.object({
    attributes: z.object({
      total_realized_pnl_usd: lenientMetric,
      total_unrealized_pnl_usd: lenientMetric,
      token_stats: z.array(z.object({
        address: z.string(),
        realized_pnl_usd: lenientMetric,
        unrealized_pnl_usd: lenientMetric,
        average_buy_price_usd: lenientMetric,
        average_sell_price_usd: lenientMetric,
      }).nullable().catch(null)).default([]),
    }),
  }),
})

export const THIN_EXIT_SHARE = 0.02

export function normalizePortfolio(
  address: string,
  balances: z.infer<typeof balancesSchema>,
  pnl: z.infer<typeof pnlSchema> | null,
  stockCoins: Map<string, StockCoin>,
  nowMs: number,
) {
  const stats = new Map((pnl?.data.attributes.token_stats ?? []).filter((s) => !!s).map((s) => [s!.address, s!]))
  const holdings = balances.data.attributes.balances
    .filter((b): b is NonNullable<typeof b> => !!b && (b.value_usd ?? 0) >= 0.01)
    .map((b) => {
      const coinId = b.coingecko_coin_id ?? null
      const stock = coinId ? stockCoins.get(coinId) : undefined
      const stat = stats.get(b.address)
      const valueUsd = b.value_usd ?? 0
      const exitLiquidityUsd = b.total_reserve_in_usd ?? null
      const unrealizedPnlUsd = pnl ? stat?.unrealized_pnl_usd ?? null : null
      const costBasis = unrealizedPnlUsd != null ? valueUsd - unrealizedPnlUsd : null
      return {
        mint: b.address,
        symbol: b.symbol ?? '',
        name: b.name ?? '',
        coinId,
        isStock: !!stock,
        image: stock?.image ?? null,
        decimals: b.decimals ?? null,
        balance: b.balance ?? null,
        balanceRaw: b.balance_raw ?? null,
        priceUsd: b.price_usd ?? null,
        valueUsd,
        change24h: b.h24_price_change_percentage ?? null,
        exitLiquidityUsd,
        thinExit: exitLiquidityUsd != null && valueUsd > THIN_EXIT_SHARE * exitLiquidityUsd,
        avgBuyPriceUsd: pnl ? stat?.average_buy_price_usd ?? null : null,
        unrealizedPnlUsd,
        unrealizedPnlPct: unrealizedPnlUsd != null && costBasis != null && costBasis > 0 ? unrealizedPnlUsd / costBasis * 100 : null,
        realizedPnlUsd: pnl ? stat?.realized_pnl_usd ?? null : null,
      }
    })
    .sort((a, b) => Number(b.isStock) - Number(a.isStock) || b.valueUsd - a.valueUsd)

  const stocks = holdings.filter((h) => h.isStock)
  const stocksValueUsd = stocks.reduce((sum, h) => sum + h.valueUsd, 0)
  const totalValueUsd = balances.data.attributes.total_value_usd ?? holdings.reduce((sum, h) => sum + h.valueUsd, 0)
  // Null unless at least one stock holding has a PnL figure: never report a missing PnL as $0.
  const sum = (key: 'unrealizedPnlUsd' | 'realizedPnlUsd') => {
    const values = stocks.map((h) => h[key]).filter((v): v is number => v != null)
    return pnl && values.length ? values.reduce((total, v) => total + v, 0) : null
  }
  return {
    address,
    asOf: new Date(nowMs).toISOString(),
    pnlAvailable: !!pnl,
    totalValueUsd,
    stocksValueUsd,
    otherValueUsd: Math.max(0, totalValueUsd - stocksValueUsd),
    unrealizedPnlUsd: sum('unrealizedPnlUsd'),
    realizedPnlUsd: sum('realizedPnlUsd'),
    holdings,
  }
}

export const wallet = new Hono<{ Bindings: Bindings }>()

wallet.get('/:address/portfolio', async (c) => {
  const address = c.req.param('address')
  if (!mintPattern.test(address)) throw new ApiError(400, 'invalid_wallet', 'Enter a valid Solana wallet address.')
  const get = createCoinGecko(c.env.COINGECKO_API_KEY, new URL(c.req.url).origin, c.executionCtx)
  const base = '/onchain/wallets/' + address
  const [balances, pnl, stockCoins] = await Promise.all([
    get(base + '/balances?networks=solana', balancesSchema, 60),
    get(base + '/pnl?networks=solana', pnlSchema, 60).catch(() => null),
    getStockCoins(c.env, get),
  ])
  return c.json(normalizePortfolio(address, balances, pnl, stockCoins, Date.now()))
})
