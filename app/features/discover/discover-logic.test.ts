import { describe, expect, it } from 'vitest'
import type { SpotRecord } from '@/features/collection/types'
import type { DiscoverItem } from '@/services/market-api'
import { discoverRefetchInterval, interleaveMovers, recentSpots } from './discover-logic'

const item = (mint: string, change24h: number | null): DiscoverItem => ({
  rwaId: mint, company: mint, ticker: mint, tokenId: mint, symbol: mint, mint, issuer: null, image: null,
  priceUsd: 1, change24h, volume24hUsd: null, liquidityUsd: null, marketCapUsd: null,
})
const spot = (id: string, rwaId: string | undefined, ts: number): SpotRecord => ({ id, kind: 'scan', symbol: id, name: id, mint: id, rwaId, priceUsd: null, ts })

describe('interleaveMovers', () => {
  it('orders by absolute move and drops duplicates and unknown changes', () => {
    const result = interleaveMovers([item('a', 3), item('b', 1)], [item('c', -2), item('a', 3), item('d', null)])
    expect(result.map((r) => r.mint)).toEqual(['a', 'c', 'b'])
  })
})

describe('recentSpots', () => {
  it('keeps the newest spot per stock and skips spots without a stock', () => {
    const result = recentSpots([spot('1', 'tesla', 1), spot('2', 'apple', 3), spot('3', 'tesla', 5), spot('4', undefined, 9)])
    expect(result.map((r) => r.id)).toEqual(['3', '2'])
  })
  it('limits the list', () => {
    const many = Array.from({ length: 8 }, (_, i) => spot(String(i), `s${i}`, i))
    expect(recentSpots(many)).toHaveLength(5)
  })
})

describe('discoverRefetchInterval', () => {
  it('polls quickly while the catalog builds, then gives up', () => {
    expect(discoverRefetchInterval(true, 1, 60_000)).toBe(10_000)
    expect(discoverRefetchInterval(true, 7, 60_000)).toBe(false)
    expect(discoverRefetchInterval(false, 1, 60_000)).toBe(60_000)
  })
})
