import { afterEach, describe, expect, it, vi } from 'vitest'
import { getStockCoins, STOCK_COINS_KEY, type StockCoin } from '../src/stock-coins'
import { balancesSchema, normalizePortfolio, pnlSchema } from '../src/wallet'
import balances from './fixtures/wallet-balances.json'
import pnl from './fixtures/wallet-pnl.json'
import stockCoinsPage from './fixtures/stock-coins-page1.json'
import { makeEnv, memoryKv, request, stubUpstream } from './harness'

const WALLET = 'S7vYFFWH6BjJyEsdrPQpqpYTqLTrPRK6KW3VwsJuRaS'
const stockMap = new Map<string, StockCoin>(stockCoinsPage.map((c) => [c.id, { image: c.image, name: c.name, symbol: c.symbol.toUpperCase() }]))
const STOCK_PAGE = (n: number) => `/coins/markets?vs_currency=usd&category=tokenized-stock&per_page=250&page=${n}`

afterEach(() => vi.unstubAllGlobals())

describe('normalizePortfolio', () => {
  const result = normalizePortfolio(WALLET, balancesSchema.parse(balances), pnlSchema.parse(pnl), stockMap, 0)

  it('marks stock holdings, drops dust and sorts stocks first by value', () => {
    expect(result.holdings.every((h) => h.valueUsd >= 0.01)).toBe(true)
    const firstOther = result.holdings.findIndex((h) => !h.isStock)
    const stocks = result.holdings.slice(0, firstOther === -1 ? undefined : firstOther)
    expect(stocks.length).toBeGreaterThan(0)
    expect(result.holdings.slice(stocks.length).every((h) => !h.isStock)).toBe(true)
    for (let i = 1; i < stocks.length; i++) expect(stocks[i - 1].valueUsd).toBeGreaterThanOrEqual(stocks[i].valueUsd)
    expect(stocks[0].image).toBe(stockMap.get(stocks[0].coinId!)?.image)
  })

  it('sums stock value and joins PnL by mint', () => {
    expect(result.pnlAvailable).toBe(true)
    expect(result.stocksValueUsd).toBeCloseTo(result.holdings.filter((h) => h.isStock).reduce((s, h) => s + h.valueUsd, 0), 4)
    expect(result.otherValueUsd).toBeCloseTo(result.totalValueUsd - result.stocksValueUsd, 4)
    const stat = pnl.data.attributes.token_stats.find((s) => result.holdings.some((h) => h.isStock && h.mint === s.address && s.unrealized_pnl_usd != null))
    if (stat) {
      const holding = result.holdings.find((h) => h.mint === stat.address)!
      expect(holding.unrealizedPnlUsd).toBeCloseTo(Number(stat.unrealized_pnl_usd), 4)
      const basis = holding.valueUsd - holding.unrealizedPnlUsd!
      if (basis > 0) expect(holding.unrealizedPnlPct).toBeCloseTo(holding.unrealizedPnlUsd! / basis * 100, 6)
    }
  })

  it('flags a thin exit when value exceeds 2% of pool liquidity', () => {
    const one = (value: string, reserve: string | null) => normalizePortfolio(WALLET, balancesSchema.parse({ data: { attributes: {
      total_value_usd: value,
      balances: [{ address: 'XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB', symbol: 'TSLAx', name: 'Tesla xStock', coingecko_coin_id: 'tesla-xstock', value_usd: value, total_reserve_in_usd: reserve }],
    } } }), null, stockMap, 0).holdings[0]
    expect(one('2001', '100000').thinExit).toBe(true)
    expect(one('2000', '100000').thinExit).toBe(false)
    expect(one('2000', null)).toMatchObject({ thinExit: false, exitLiquidityUsd: null })
  })

  it('reports PnL as unavailable without the PnL response', () => {
    const noPnl = normalizePortfolio(WALLET, balancesSchema.parse(balances), null, stockMap, 0)
    expect(noPnl).toMatchObject({ pnlAvailable: false, unrealizedPnlUsd: null, realizedPnlUsd: null })
    expect(noPnl.holdings.every((h) => h.unrealizedPnlUsd === null && h.avgBuyPriceUsd === null)).toBe(true)
  })
})

describe('GET /v1/wallet/:address/portfolio', () => {
  it('serves balances with PnL and a 60 s cache', async () => {
    const calls = stubUpstream({
      ['/onchain/wallets/' + WALLET + '/balances?networks=solana']: balances,
      ['/onchain/wallets/' + WALLET + '/pnl?networks=solana']: pnl,
      [STOCK_PAGE(1)]: stockCoinsPage,
    })
    const { response, body } = await request('/v1/wallet/' + WALLET + '/portfolio')
    expect(response.status).toBe(200)
    expect(response.headers.get('Cache-Control')).toBe('public, max-age=60')
    expect(body).toMatchObject({ address: WALLET, pnlAvailable: true })
    expect(calls.filter((c) => c.startsWith('/coins/markets'))).toHaveLength(1)
  })

  it('still answers when PnL fails', async () => {
    stubUpstream({
      ['/onchain/wallets/' + WALLET + '/balances?networks=solana']: balances,
      ['/onchain/wallets/' + WALLET + '/pnl?networks=solana']: new Response('{}', { status: 500 }),
      [STOCK_PAGE(1)]: stockCoinsPage,
    })
    const { response, body } = await request('/v1/wallet/' + WALLET + '/portfolio')
    expect(response.status).toBe(200)
    expect(body.pnlAvailable).toBe(false)
  })

  it('rejects an invalid address', async () => {
    stubUpstream({})
    expect((await request('/v1/wallet/not-a-wallet/portfolio')).response.status).toBe(400)
  })
})

describe('getStockCoins', () => {
  const get = async <T,>(path: string, schema: { parse(v: unknown): T }) => {
    const response = await fetch('https://pro-api.coingecko.com/api/v3' + path)
    if (!response.ok) throw new Error('upstream ' + response.status)
    return schema.parse(await response.json())
  }

  it('rebuilds when KV is empty and stops at a short page', async () => {
    const calls = stubUpstream({ [STOCK_PAGE(1)]: stockCoinsPage })
    const kv = memoryKv()
    const map = await getStockCoins({ SPOTTED_KV: kv }, get as never, { nowMs: 1000 })
    expect(map.size).toBe(stockCoinsPage.length)
    expect(calls).toEqual([STOCK_PAGE(1)])
    expect(JSON.parse(kv.store.get(STOCK_COINS_KEY)!).builtAt).toBe(1000)
  })

  it('uses a fresh KV copy without calling upstream', async () => {
    const calls = stubUpstream({})
    const kv = memoryKv({ [STOCK_COINS_KEY]: JSON.stringify({ builtAt: 1000, coins: { 'tesla-xstock': { image: null, name: 'Tesla xStock', symbol: 'TSLAX' } } }) })
    const map = await getStockCoins({ SPOTTED_KV: kv }, get as never, { nowMs: 2000 })
    expect(map.has('tesla-xstock')).toBe(true)
    expect(calls).toEqual([])
  })

  it('falls back to stale KV, then to an empty map, when rebuilding fails', async () => {
    stubUpstream({})
    const stale = memoryKv({ [STOCK_COINS_KEY]: JSON.stringify({ builtAt: 0, coins: { 'tesla-xstock': { image: null, name: 'Tesla xStock', symbol: 'TSLAX' } } }) })
    expect((await getStockCoins({ SPOTTED_KV: stale }, get as never, { nowMs: 90_000_000 })).size).toBe(1)
    expect((await getStockCoins({ SPOTTED_KV: memoryKv() }, get as never)).size).toBe(0)
  })
})
