import { describe, expect, it } from 'vitest'
import { type createCoinGecko } from '../src/coingecko'
import { derivativesSchema, perpReference, premiumPct, verdict, type Derivative } from '../src/fair-price'
import { buildStock } from '../src/stock'
import derivativesFixture from './fixtures/derivatives-tesla.json'
import fixture from './fixtures/tesla.json'

const tickers = derivativesSchema.parse(derivativesFixture)
const fixtureNow = Math.max(...tickers.map((t) => t.last_traded_at ?? 0))

function ticker(overrides: Partial<Derivative>): Derivative {
  return {
    market: 'Test (Futures)', symbol: 'TSLAUSDT', rwa_id: 'tesla', contract_type: 'perpetual',
    index: 100, open_interest: 1_000_000, funding_rate: 0.0001, last_traded_at: 1_000_000,
    ...overrides,
  }
}

describe('perpReference', () => {
  it('parses the live fixture: price is a number, index is kept', () => {
    expect(tickers.length).toBeGreaterThan(2)
    expect(typeof tickers[0].price).toBe('number')
    expect(typeof tickers[0].index).toBe('number')
  })

  it('returns an OI-weighted reference from the live fixture', () => {
    const result = perpReference(tickers, 'tesla', fixtureNow)
    expect(result).not.toBeNull()
    const ref = result!
    expect(ref.sources.length).toBeGreaterThanOrEqual(2)
    for (let i = 1; i < ref.sources.length; i++) {
      expect(ref.sources[i - 1].openInterestUsd).toBeGreaterThanOrEqual(ref.sources[i].openInterestUsd)
    }
    expect(ref.sources.map((s) => s.index)).toContain(ref.price)
    expect(ref.asOf).toBe(new Date(fixtureNow * 1000).toISOString())
  })

  it('drops stale, non-perpetual, other-asset and outlier tickers', () => {
    const now = 1_000_000
    const result = perpReference([
      ticker({ market: 'A', index: 100, open_interest: 10 }),
      ticker({ market: 'B', index: 101, open_interest: 10 }),
      ticker({ market: 'Stale', index: 100.5, last_traded_at: now - 7201 }),
      ticker({ market: 'Quarterly', contract_type: 'futures' }),
      ticker({ market: 'Other', rwa_id: 'apple' }),
      ticker({ market: 'Outlier', index: 120, open_interest: 1e9 }),
      ticker({ market: 'NoOI', open_interest: 0 }),
    ], 'tesla', now)
    expect(result?.sources.map((s) => s.exchange).sort()).toEqual(['A', 'B'])
  })

  it('keeps a ticker traded exactly 2 hours ago', () => {
    const now = 1_000_000
    const result = perpReference([
      ticker({ market: 'A', last_traded_at: now - 7200 }),
      ticker({ market: 'B', last_traded_at: now }),
    ], 'tesla', now)
    expect(result?.sources).toHaveLength(2)
  })

  it('computes the OI-weighted median and funding mean on a 3-ticker case', () => {
    const result = perpReference([
      ticker({ market: 'Low', index: 99, open_interest: 20, funding_rate: 0.01 }),
      ticker({ market: 'Mid', index: 100, open_interest: 20, funding_rate: 0.02 }),
      ticker({ market: 'High', index: 101, open_interest: 60, funding_rate: null }),
    ], 'tesla', 1_000_000)
    // Cumulative OI by index: 20, 40, 100 of 100. The first to reach 50 is High.
    expect(result?.price).toBe(101)
    expect(result?.fundingRate).toBeCloseTo(0.015, 10)
    expect(result?.sources[0].exchange).toBe('High')
  })

  it('returns null with fewer than 2 live tickers', () => {
    expect(perpReference([ticker({})], 'tesla', 1_000_000)).toBeNull()
    expect(perpReference([], 'tesla', 1_000_000)).toBeNull()
  })
})

describe('premiumPct and verdict', () => {
  it('computes the premium against a reference', () => {
    expect(premiumPct(101, 100)).toBeCloseTo(1, 10)
    expect(premiumPct(99, 100)).toBeCloseTo(-1, 10)
    expect(premiumPct(null, 100)).toBeNull()
    expect(premiumPct(100, null)).toBeNull()
    expect(premiumPct(100, 0)).toBeNull()
  })

  it('maps every boundary', () => {
    expect(verdict(null)).toBeNull()
    expect(verdict(0)).toBe('fair')
    expect(verdict(0.5)).toBe('fair')
    expect(verdict(-0.5)).toBe('fair')
    expect(verdict(0.51)).toBe('slight_premium')
    expect(verdict(2)).toBe('slight_premium')
    expect(verdict(2.01)).toBe('premium')
    expect(verdict(-0.51)).toBe('slight_discount')
    expect(verdict(-2)).toBe('slight_discount')
    expect(verdict(-2.01)).toBe('discount')
  })
})

describe('buildStock fair price', () => {
  const mint = 'XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB'
  const responses: Record<string, unknown> = {
    '/rwas/tesla?tokens=true': {
      id: 'tesla', name: 'Tesla', symbol: 'tsla', asset_type: 'stock',
      tokens: [{ id: 'tesla-xstock', name: 'Tesla xStock', symbol: 'tslax', platforms: { solana: mint }, issuer_details: { name: 'xStocks' } }],
    },
    '/rwas/markets?ids=tesla': [{ id: 'tesla', name: 'Tesla', symbol: 'tsla', asset_type: 'stock', tokenized_market_data: { current_price: 349.8 } }],
    '/coins/markets?vs_currency=usd&ids=tesla-xstock&per_page=250': [{ id: 'tesla-xstock', image: null, current_price: 350, price_change_percentage_24h: -1 }],
    ['/onchain/simple/networks/solana/token_price/' + mint + '?include_24hr_price_change=true']: fixture.xstockPrice,
    ['/onchain/networks/solana/tokens/' + mint + '/info']: fixture.xstockInfo,
    ['/onchain/networks/solana/tokens/' + mint + '/pools']: fixture.xstockPools,
    '/derivatives?rwa_ids=tesla': derivativesFixture,
  }
  const get: ReturnType<typeof createCoinGecko> = async (path, schema) => {
    if (!(path in responses)) throw new Error('Unexpected request ' + path)
    return schema.parse(responses[path])
  }

  it('keeps the old fields and adds fair, premiumPct and verdict', async () => {
    const stock = await buildStock(get, 'tesla', fixtureNow * 1000)
    expect(stock.fair.referenceKind).toBe('perp_index')
    expect(stock.fair.perpIndex).not.toBeNull()
    expect(stock.fair.tokenizedMarket).toBe(349.8)
    expect(stock.referencePrice).toBe(stock.fair.perpIndex)
    expect(stock.referencePriceKind).toBe('perp_index')
    const [version] = stock.versions
    expect(version.premiumPct).toBeCloseTo(premiumPct(version.priceUsd, stock.fair.reference)!, 10)
    expect(version.verdict).toBe(verdict(version.premiumPct))
  })

  it('falls back to the tokenized market when derivatives fail', async () => {
    const failing: ReturnType<typeof createCoinGecko> = async (path, schema) => {
      if (path.startsWith('/derivatives')) throw new Error('boom')
      return get(path, schema, 60)
    }
    const stock = await buildStock(failing, 'tesla', fixtureNow * 1000)
    expect(stock.fair).toMatchObject({ perpIndex: null, reference: 349.8, referenceKind: 'tokenized_market', sources: [] })
    expect(stock.referencePrice).toBe(349.8)
  })
})
