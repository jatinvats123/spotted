import { describe, expect, it } from 'vitest'
import { infoSchema, poolsSchema, priceSchema, searchSchema } from '../src/coingecko'
import { normalizeOnchain, normalizeSearch } from '../src/normalize'
import fixture from './fixtures/tesla.json'

describe('CoinGecko normalization', () => {
  it('keeps the underlying stock and excludes the unrelated inverse ETF from stock results', () => {
    const result = normalizeSearch(searchSchema.parse(fixture.search))
    expect(result.stocks).toEqual([{ id: 'tesla', company: 'Tesla', ticker: 'TSLA' }])
  })

  it('returns numeric metrics and uses the highest-liquidity pool first', () => {
    const mint = 'XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB'
    const result = normalizeOnchain(mint, priceSchema.parse(fixture.xstockPrice),
      infoSchema.parse(fixture.xstockInfo), poolsSchema.parse(fixture.xstockPools))
    expect(result.priceUsd).toBeCloseTo(348.6612, 4)
    expect(result.change24h).toBeCloseTo(-2.9314, 4)
    expect(result.holders).toBe(70982)
    expect(result.topPools[0].liquidityUsd).toBeCloseTo(1902368.2181, 4)
    expect(result.topPools[0].volume24hUsd).toBeCloseTo(1871666.9653, 4)
  })

  it('preserves null prices and converts a blank 24-hour change to null', () => {
    const mint = 'KeGv7bsfR4MheC1CkmnAVceoApjrkvBhHYjWb67ondo'
    const result = normalizeOnchain(mint, priceSchema.parse(fixture.ondoPrice))
    expect(result.priceUsd).toBeNull()
    expect(result.change24h).toBeNull()
    expect(result.topPools).toEqual([])
  })
})
