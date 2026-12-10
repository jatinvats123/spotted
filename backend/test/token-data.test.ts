import { afterEach, describe, expect, it, vi } from 'vitest'
import { infoSchema } from '../src/coingecko'
import {
  holdersChartSchema, normalizeActivity, normalizeHolders, normalizeOhlcv, ohlcvSchema, parseRange, shortAddress,
  topHoldersSchema, tradesSchema,
} from '../src/token-data'
import holdersChart from './fixtures/token-holders-chart.json'
import info from './fixtures/token-info-full.json'
import ohlcv15m from './fixtures/token-ohlcv-15m.json'
import ohlcv1d from './fixtures/token-ohlcv-1d.json'
import ohlcv1h from './fixtures/token-ohlcv-1h.json'
import ohlcv4h from './fixtures/token-ohlcv-4h.json'
import simplePrice from './fixtures/simple-token-price-full.json'
import teslaFixture from './fixtures/tesla.json'
import topHolders from './fixtures/token-top-holders.json'
import trades from './fixtures/token-trades.json'
import { request, stubUpstream } from './harness'

const MINT = 'XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB'
const TOKEN = '/onchain/networks/solana/tokens/' + MINT

afterEach(() => vi.unstubAllGlobals())

describe('chart', () => {
  it('parses ranges', () => {
    expect(parseRange(undefined)).toBe('1W')
    expect(parseRange('1d')).toBe('1D')
    expect(() => parseRange('5Y')).toThrow()
  })

  it.each([['1D', ohlcv15m], ['1W', ohlcv1h], ['1M', ohlcv4h], ['3M', ohlcv1d]] as const)('normalizes %s candles ascending in ms', (range, fixture) => {
    const result = normalizeOhlcv(range, ohlcvSchema.parse(fixture))
    expect(result.candles.length).toBe(fixture.data.attributes.ohlcv_list.length)
    for (let i = 1; i < result.candles.length; i++) expect(result.candles[i].t).toBeGreaterThan(result.candles[i - 1].t)
    const newest = fixture.data.attributes.ohlcv_list[0]
    expect(result.candles[result.candles.length - 1]).toEqual({ t: newest[0] * 1000, o: newest[1], h: newest[2], l: newest[3], c: newest[4], v: newest[5] })
    expect(result.base.symbol).toBe(fixture.meta.base.symbol)
  })

  it('serves the 1D range from 15-minute candles with a 60 s cache', async () => {
    const calls = stubUpstream({ [TOKEN + '/ohlcv/minute?aggregate=15&limit=96&currency=usd']: ohlcv15m })
    const { response, body } = await request('/v1/onchain/token/' + MINT + '/ohlcv?range=1D')
    expect(response.status).toBe(200)
    expect(response.headers.get('Cache-Control')).toBe('public, max-age=60')
    expect((body.candles as unknown[]).length).toBe(96)
    expect(calls).toHaveLength(1)
  })

  it('returns empty candles when GeckoTerminal has no chart', async () => {
    stubUpstream({})
    const { response, body } = await request('/v1/onchain/token/' + MINT + '/ohlcv?range=3M')
    expect(response.status).toBe(200)
    expect(response.headers.get('Cache-Control')).toBe('public, max-age=600')
    expect(body.candles).toEqual([])
  })

  it('rejects a bad mint and a bad range', async () => {
    stubUpstream({})
    expect((await request('/v1/onchain/token/nope/ohlcv')).response.status).toBe(400)
    expect((await request('/v1/onchain/token/' + MINT + '/ohlcv?range=10Y')).response.status).toBe(400)
  })
})

describe('activity', () => {
  const parsed = tradesSchema.parse(trades)
  const newest = Math.max(...trades.data.map((t) => Date.parse(t.attributes.block_timestamp)))

  it('normalizes trades newest first with short wallets and per-trade prices', () => {
    const result = normalizeActivity(MINT, parsed, newest)
    expect(result.trades.length).toBeLessThanOrEqual(20)
    expect(result.sampleSize).toBe(trades.data.filter((t) => !t.attributes.is_anomalous).length)
    for (let i = 1; i < result.trades.length; i++) expect(result.trades[i - 1].ts).toBeGreaterThanOrEqual(result.trades[i].ts)
    const first = result.trades[0]
    expect(first.wallet).toMatch(/^.{4}….{4}$/)
    expect(first.priceUsd).toBeGreaterThan(0)
    expect(result.oldestTs).toBeLessThanOrEqual(first.ts)
    const h24 = result.h24
    expect(h24.buys + h24.sells).toBe(result.sampleSize)
  })

  it('drops anomalous trades and counts windows honestly', () => {
    const now = Date.parse('2026-12-10T12:00:00Z')
    const trade = (kind: string, usd: number, at: string, wallet: string, anomalous = false) => ({
      attributes: {
        kind, volume_in_usd: String(usd), tx_from_address: wallet, tx_hash: 'sig' + usd, is_anomalous: anomalous, pool_dex: 'orca',
        block_timestamp: at, from_token_address: MINT, to_token_address: 'x', price_from_in_usd: '350', price_to_in_usd: '1',
      },
    })
    const result = normalizeActivity(MINT, tradesSchema.parse({ data: [
      trade('buy', 100, '2026-12-10T11:30:00Z', 'WalletAAAAAAAAAA'),
      trade('sell', 40, '2026-12-10T11:50:00Z', 'WalletBBBBBBBBBB'),
      trade('buy', 999, '2026-12-10T11:55:00Z', 'WalletCCCCCCCCCC', true),
      trade('buy', 10, '2026-12-10T02:00:00Z', 'WalletAAAAAAAAAA'),
    ] }), now)
    expect(result.sampleSize).toBe(3)
    expect(result.h1).toEqual({ buys: 1, sells: 1, buyUsd: 100, sellUsd: 40, uniqueWallets: 2 })
    expect(result.h24).toEqual({ buys: 2, sells: 1, buyUsd: 110, sellUsd: 40, uniqueWallets: 2 })
    expect(result.oldestTs).toBe(Date.parse('2026-12-10T02:00:00Z'))
    expect(result.trades[0]).toMatchObject({ kind: 'sell', usd: 40, priceUsd: 350, wallet: 'Wall…BBBB', dex: 'orca' })
  })

  it('serves activity with a 30 s cache', async () => {
    stubUpstream({ [TOKEN + '/trades']: trades })
    const { response, body } = await request('/v1/onchain/token/' + MINT + '/activity')
    expect(response.status).toBe(200)
    expect(response.headers.get('Cache-Control')).toBe('public, max-age=30')
    expect(body.sampleSize).toBeGreaterThan(0)
  })

  it('shortens addresses', () => {
    expect(shortAddress('S7vYFFWH6BjJyEsdrPQpqpYTqLTrPRK6KW3VwsJuRaS')).toBe('S7vY…uRaS')
  })
})

describe('holders', () => {
  it('normalizes the series, top holders and distribution', () => {
    const result = normalizeHolders(holdersChartSchema.parse(holdersChart), topHoldersSchema.parse(topHolders), infoSchema.parse(info))
    const list = holdersChart.data.attributes.token_holders_list
    expect(result.series).toHaveLength(list.length)
    expect(result.series[0][0]).toBeLessThan(result.series[result.series.length - 1][0])
    expect(result.count).toBe(info.data.attributes.holders.count)
    expect(result.change30d).toBe(list[list.length - 1][1] as number - (list[0][1] as number))
    expect(result.changePct30d).toBeCloseTo((result.change30d ?? 0) / (list[0][1] as number) * 100, 8)
    expect(result.top[0]).toMatchObject({ rank: 1, address: topHolders.data.attributes.holders[0].address })
    expect(result.top[0].percentage).toBeCloseTo(Number(topHolders.data.attributes.holders[0].percentage), 6)
    expect(result.top.length).toBeLessThanOrEqual(10)
    expect(result.distribution?.top10).toBeCloseTo(Number(info.data.attributes.holders.distribution_percentage.top_10), 6)
  })

  it('serves holders with a 10 minute cache', async () => {
    stubUpstream({
      [TOKEN + '/holders_chart?days=30']: holdersChart,
      [TOKEN + '/top_holders']: topHolders,
      [TOKEN + '/info']: info,
    })
    const { response, body } = await request('/v1/onchain/token/' + MINT + '/holders')
    expect(response.status).toBe(200)
    expect(response.headers.get('Cache-Control')).toBe('public, max-age=600')
    expect(body.count).toBe(info.data.attributes.holders.count)
  })

  it('returns 404 when no holder data exists', async () => {
    stubUpstream({})
    expect((await request('/v1/onchain/token/' + MINT + '/holders')).response.status).toBe(404)
  })
})

describe('token route', () => {
  it('adds GT Score details, distribution, honeypot and categories', async () => {
    const attrs = info.data.attributes
    stubUpstream({
      [TOKEN]: { data: { attributes: { name: attrs.name, symbol: attrs.symbol, image_url: attrs.image_url } } },
      ['/onchain/simple/networks/solana/token_price/' + MINT + '?include_24hr_price_change=true']: simplePrice,
      [TOKEN + '/info']: info,
      [TOKEN + '/pools']: teslaFixture.xstockPools,
    })
    const { response, body } = await request('/v1/onchain/token/' + MINT)
    expect(response.status).toBe(200)
    expect(body).toMatchObject({
      mint: MINT,
      gtScoreDetails: attrs.gt_score_details,
      isHoneypot: attrs.is_honeypot,
      coingeckoCoinId: attrs.coingecko_coin_id,
      categories: attrs.categories,
    })
    expect(body.holderDistribution).toMatchObject({ top10: Number(attrs.holders.distribution_percentage.top_10) })
    expect(body.priceUsd).toBeGreaterThan(0)
  })
})
