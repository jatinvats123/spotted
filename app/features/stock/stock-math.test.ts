import { describe, expect, it } from 'vitest'
import { authorityLabel, changePct, fairSentence, fairStrip, perpSourcesLine, sampleLimited, sellableMint, timeAgo } from './stock-math'

const source = (exchange: string, openInterestUsd: number) => ({ exchange, symbol: 'TSLA', index: 1, openInterestUsd, fundingRate: null, lastTradedAt: '' })

describe('changePct', () => {
  it('computes percent change and guards bad input', () => {
    expect(changePct(100, 110)).toBeCloseTo(10)
    expect(changePct(0, 1)).toBeNull()
    expect(changePct(null, 1)).toBeNull()
  })
})

describe('fairStrip', () => {
  it('places values between padded min and max', () => {
    const strip = fairStrip([{ key: 'a', value: 100 }, { key: 'b', value: 102 }, { key: 'c', value: null }])!
    expect(strip.min).toBeCloseTo(99.5)
    expect(strip.max).toBeCloseTo(102.51)
    expect(strip.points).toHaveLength(2)
    expect(strip.points[0].position).toBeGreaterThan(0)
    expect(strip.points[1].position).toBeLessThan(1)
  })
  it('needs at least two values', () => {
    expect(fairStrip([{ key: 'a', value: 100 }])).toBeNull()
  })
})

describe('fairSentence', () => {
  it('describes the gap to the reference', () => {
    expect(fairSentence('TSLAX', -0.247, 'perp_index')).toBe('TSLAX is 0.25% below the perp index.')
    expect(fairSentence('TSLAX', 1.5, 'tokenized_market')).toBe('TSLAX is 1.50% above the tokenized market price.')
    expect(fairSentence('TSLAX', null, 'perp_index')).toBeNull()
  })
})

describe('perpSourcesLine', () => {
  it('names the top two exchanges by open interest', () => {
    expect(perpSourcesLine([source('Bybit', 5), source('Binance', 10), source('OKX', 1), source('Binance', 3)])).toBe('4 markets · Binance, Bybit +1 more')
    expect(perpSourcesLine([source('XT.COM (Derivatives)', 1)])).toBe('1 market · XT.COM')
    expect(perpSourcesLine([])).toBe('CoinGecko derivatives')
  })
})

describe('timeAgo', () => {
  it('rounds to minutes, hours and days', () => {
    expect(timeAgo(0, 30_000)).toBe('just now')
    expect(timeAgo(0, 4 * 60_000)).toBe('4m ago')
    expect(timeAgo(0, 3 * 3_600_000)).toBe('3h ago')
    expect(timeAgo(0, 72 * 3_600_000)).toBe('3d ago')
  })
})

describe('sampleLimited', () => {
  it('is true when the oldest trade is inside the window', () => {
    expect(sampleLimited(9_000, 2_000, 10_000)).toBe(true)
    expect(sampleLimited(7_000, 2_000, 10_000)).toBe(false)
    expect(sampleLimited(null, 2_000, 10_000)).toBe(false)
  })
})

describe('authority and sell helpers', () => {
  it('labels authorities', () => {
    expect(authorityLabel('abc')).toBe('Held by the issuer')
    expect(authorityLabel(null)).toBe('Renounced')
  })
  it('prefers the best version when held', () => {
    expect(sellableMint(['a', 'b', null], 'b', new Set(['a', 'b']))).toBe('b')
    expect(sellableMint(['a', 'b'], 'b', new Set(['a']))).toBe('a')
    expect(sellableMint(['a'], 'a', new Set())).toBeNull()
  })
})
