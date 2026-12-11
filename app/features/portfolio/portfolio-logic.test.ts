import { describe, expect, it } from 'vitest'
import type { SpotRecord } from '@/features/collection/types'
import type { DiscoverItem, Holding } from '@/services/market-api'
import { initialSegment, pnlLabel, pnlPctOfCost, rwaIdForMint, splitHoldings } from './portfolio-logic'

const holding = (mint: string, isStock: boolean, valueUsd: number, balance: number | null = 1): Holding => ({
  mint, symbol: mint, name: mint, coinId: null, isStock, image: null, decimals: 6, balance, balanceRaw: null, priceUsd: null,
  valueUsd, change24h: null, exitLiquidityUsd: null, thinExit: false, avgBuyPriceUsd: null, unrealizedPnlUsd: null,
  unrealizedPnlPct: null, realizedPnlUsd: null,
})

describe('initialSegment', () => {
  it('prefers the param, then the wallet state', () => {
    expect(initialSegment('spotted', true)).toBe('spotted')
    expect(initialSegment(['owned'], false)).toBe('owned')
    expect(initialSegment(undefined, true)).toBe('owned')
    expect(initialSegment('nonsense', false)).toBe('spotted')
  })
})

describe('splitHoldings', () => {
  it('splits stocks from other tokens, sorted by value, without empty balances', () => {
    const { stocks, other } = splitHoldings([holding('a', true, 5), holding('b', false, 9), holding('c', true, 50), holding('d', true, 80, 0)])
    expect(stocks.map((h) => h.mint)).toEqual(['c', 'a'])
    expect(other.map((h) => h.mint)).toEqual(['b'])
  })
})

describe('pnlPctOfCost', () => {
  it('measures PnL against the cost basis', () => {
    expect(pnlPctOfCost(110, 10)).toBeCloseTo(10)
    expect(pnlPctOfCost(90, -10)).toBeCloseTo(-10)
    expect(pnlPctOfCost(10, 10)).toBeNull()
    expect(pnlPctOfCost(10, null)).toBeNull()
  })
})

describe('pnlLabel', () => {
  const format = (usd: number) => (usd < 0 ? '−' : '+') + '$' + Math.abs(usd).toFixed(2)
  it('joins money and percent', () => {
    expect(pnlLabel(12.4, 3.14, format)).toBe('+$12.40 (+3.1%)')
    expect(pnlLabel(-2, -1.04, format)).toBe('−$2.00 (−1.0%)')
    expect(pnlLabel(5, null, format)).toBe('+$5.00')
    expect(pnlLabel(null, 3, format)).toBeNull()
  })
})

describe('rwaIdForMint', () => {
  it('looks in the catalog, then the spots', () => {
    const catalog = [{ mint: 'm1', rwaId: 'tesla' }] as DiscoverItem[]
    const spots = [{ mint: 'm2', rwaId: 'apple' }] as SpotRecord[]
    expect(rwaIdForMint('m1', catalog, spots)).toBe('tesla')
    expect(rwaIdForMint('m2', catalog, spots)).toBe('apple')
    expect(rwaIdForMint('m3', catalog, spots)).toBeNull()
  })
})
