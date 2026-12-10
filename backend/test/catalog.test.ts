import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  buildCatalog, CATALOG_IDS, CATALOG_KEY, globalSchema, moodLabel, normalizeDiscover, type Catalog,
} from '../src/catalog'
import { createCoinGecko } from '../src/coingecko'
import { scheduled } from '../src/index'
import global from './fixtures/global.json'
import { makeContext, makeEnv, memoryKv, request, stubUpstream, type Upstream } from './harness'

afterEach(() => vi.unstubAllGlobals())

const FULL = '?include_24hr_price_change=true&include_total_reserve_in_usd=true&include_24hr_vol=true&include_market_cap=true'
const MINT_A1 = 'AaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaA1'
const MINT_A2 = 'AaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaA2'
const MINT_T = 'XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB'
const MINT_THIN = 'NnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnN1'

/** Test-only upstream: apple has two Solana versions, tesla one, nvidia only a thin pool, the rest 404. */
function catalogUpstream(): Upstream {
  const rwa = (id: string, name: string, symbol: string, tokens: { id: string; symbol: string; mint?: string; issuer: string }[]) => ({
    id, name, symbol, asset_type: 'stock',
    tokens: tokens.map((t) => ({ id: t.id, name: t.id, symbol: t.symbol, platforms: t.mint ? { solana: t.mint } : { ethereum: '0x1' }, issuer_details: { name: t.issuer } })),
  })
  const mints = [MINT_A1, MINT_A2, MINT_T, MINT_THIN]
  return {
    '/rwas/apple?tokens=true': rwa('apple', 'Apple', 'aapl', [
      { id: 'apple-xstock', symbol: 'aaplx', mint: MINT_A1, issuer: 'xStocks' },
      { id: 'apple-other', symbol: 'aaplo', mint: MINT_A2, issuer: 'Other' },
      { id: 'apple-eth', symbol: 'aaple', issuer: 'Eth' },
    ]),
    '/rwas/tesla?tokens=true': rwa('tesla', 'Tesla', 'tsla', [{ id: 'tesla-xstock', symbol: 'tslax', mint: MINT_T, issuer: 'xStocks' }]),
    '/rwas/nvidia?tokens=true': rwa('nvidia', 'NVIDIA', 'nvda', [{ id: 'nvidia-thin', symbol: 'nvdat', mint: MINT_THIN, issuer: 'Thin' }]),
    ['/onchain/simple/networks/solana/token_price/' + mints.join(',') + FULL]: { data: { attributes: {
      token_prices: { [MINT_A1]: '280', [MINT_A2]: '281', [MINT_T]: '346', [MINT_THIN]: '180' },
      h24_price_change_percentage: { [MINT_A1]: '1.5', [MINT_A2]: '1', [MINT_T]: '-2.5', [MINT_THIN]: '0' },
      h24_volume_usd: { [MINT_A1]: '1000', [MINT_A2]: '10', [MINT_T]: '5000', [MINT_THIN]: '1' },
      market_cap_usd: {},
      total_reserve_in_usd: { [MINT_A1]: '30000', [MINT_A2]: '900000', [MINT_T]: '2000000', [MINT_THIN]: '24999' },
    } } },
    '/coins/markets?vs_currency=usd&ids=apple-other,tesla-xstock&per_page=250': [
      { id: 'apple-other', image: 'https://img.test/a.png', current_price: 281, price_change_percentage_24h: 1 },
    ],
  }
}

const getFor = (ctx: ExecutionContext) => createCoinGecko('test-key', 'http://worker.local', ctx)

describe('buildCatalog', () => {
  it('picks the most liquid Solana version over $25k per stock and writes KV', async () => {
    stubUpstream(catalogUpstream())
    const kv = memoryKv()
    const catalog = await buildCatalog({ SPOTTED_KV: kv }, getFor(makeContext().ctx), { delayMs: 0, nowMs: 5 })
    expect(catalog?.items).toEqual([
      { rwaId: 'apple', company: 'Apple', ticker: 'AAPL', tokenId: 'apple-other', symbol: 'AAPLO', mint: MINT_A2, issuer: 'Other', image: 'https://img.test/a.png' },
      { rwaId: 'tesla', company: 'Tesla', ticker: 'TSLA', tokenId: 'tesla-xstock', symbol: 'TSLAX', mint: MINT_T, issuer: 'xStocks', image: null },
    ])
    expect(JSON.parse(kv.store.get(CATALOG_KEY)!).builtAt).toBe(5)
  })

  it('covers every buyable id', () => {
    expect(CATALOG_IDS).toHaveLength(20)
    expect(CATALOG_IDS).toContain('tesla')
  })
})

describe('normalizeDiscover', () => {
  const catalog: Catalog = {
    builtAt: 0,
    items: ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((id) => ({ rwaId: id, company: id, ticker: id.toUpperCase(), tokenId: id, symbol: id, mint: id, issuer: null, image: null })),
  }
  const changes = { a: 5, b: -1, c: 3, d: -4, e: 0.5, f: 7, g: 1 } as Record<string, number>
  const prices = {
    token_prices: Object.fromEntries(Object.keys(changes).map((k) => [k, 10])),
    h24_price_change_percentage: changes,
    h24_volume_usd: { a: 1, b: 2, c: 3, d: 4, e: 5, f: 6 },
    market_cap_usd: {},
    total_reserve_in_usd: { a: 60, b: 50, c: 40, d: 30, e: 20, f: 10, g: 70 },
  }
  const result = normalizeDiscover(catalog, prices, globalSchema.parse(global), 0)

  it('ranks gainers, losers, most traded and most liquid', () => {
    expect(result.gainers.map((i) => i.rwaId)).toEqual(['f', 'a', 'c', 'g', 'e'])
    expect(result.losers.map((i) => i.rwaId)).toEqual(['d', 'b'])
    expect(result.mostTraded.map((i) => i.rwaId)).toEqual(['f', 'e', 'd', 'c', 'b'])
    expect(result.mostLiquid.map((i) => i.rwaId)).toEqual(['g', 'a', 'b', 'c', 'd'])
  })

  it('reads the fear and greed index from /global', () => {
    expect(result.mood).toEqual({ value: global.data.fear_and_greed_index.value, label: moodLabel(global.data.fear_and_greed_index.sentiment) })
    expect(moodLabel('extreme_fear')).toBe('Extreme fear')
    expect(normalizeDiscover(catalog, prices, null, 0).mood).toBeNull()
  })
})

describe('GET /v1/discover', () => {
  it('starts one catalog build and answers pending with no-store', async () => {
    stubUpstream(catalogUpstream())
    const env = makeEnv()
    const context = makeContext()
    const { response, body } = await request('/v1/discover', env, context)
    expect(response.status).toBe(200)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    expect(body).toEqual({ catalogPending: true, items: [] })
    await context.settle()
    expect(env.SPOTTED_KV.store.has(CATALOG_KEY)).toBe(true)
  })

  it('serves live prices for a built catalog with a 60 s cache', async () => {
    const catalog: Catalog = { builtAt: 0, items: [{ rwaId: 'tesla', company: 'Tesla', ticker: 'TSLA', tokenId: 'tesla-xstock', symbol: 'TSLAX', mint: MINT_T, issuer: 'xStocks', image: null }] }
    stubUpstream({
      ['/onchain/simple/networks/solana/token_price/' + MINT_T + FULL]: { data: { attributes: { token_prices: { [MINT_T]: '346' }, h24_price_change_percentage: { [MINT_T]: '-1' } } } },
      '/global': global,
    })
    const { response, body } = await request('/v1/discover', makeEnv(memoryKv({ [CATALOG_KEY]: JSON.stringify(catalog) })))
    expect(response.status).toBe(200)
    expect(response.headers.get('Cache-Control')).toBe('public, max-age=60')
    expect(body).toMatchObject({ items: [{ rwaId: 'tesla', priceUsd: 346, change24h: -1, liquidityUsd: null }], losers: [{ rwaId: 'tesla' }], mood: { value: 14 } })
  })
})

describe('scheduled', () => {
  it('rebuilds the catalog and the stock-coin index', async () => {
    const calls = stubUpstream({ ...catalogUpstream(), '/coins/markets?vs_currency=usd&category=tokenized-stock&per_page=250&page=1': [] })
    const env = makeEnv()
    const context = makeContext()
    await scheduled({} as ScheduledController, env as never, context.ctx)
    await context.settle()
    expect(env.SPOTTED_KV.store.has(CATALOG_KEY)).toBe(true)
    expect(calls).toContain('/coins/markets?vs_currency=usd&category=tokenized-stock&per_page=250&page=1')
  }, 20_000)
})
