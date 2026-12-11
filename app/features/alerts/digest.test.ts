import { expect, it } from 'vitest'
import type { LivePrices, SpotRecord } from '@/features/collection/types'
import { closeSnapshot, digestChanges, digestWindow } from './digest'

const live = (priceUsd: number) => ({ priceUsd, change24h: null })
const spot = (mint: string, symbol: string): SpotRecord => ({ mint, symbol, id: mint, name: symbol, ts: 0, priceUsd: null, kind: 'scan' })

it('averages priced moves once per mint and reports the biggest absolute move', () => {
  const before: LivePrices = { a: live(100), b: live(100) }
  const after: LivePrices = { a: live(95), b: live(110) }
  expect(digestChanges([spot('a', 'A'), spot('b', 'B'), spot('b', 'B'), spot('c', 'C')], before, after))
    .toEqual({ average: 2.5, biggest: { symbol: 'B', change: 10 } })
  expect(digestChanges([spot('c', 'C')], before, after)).toBeNull()
})

it('keeps the first snapshot for each market close', () => {
  const original = closeSnapshot(null, 1, { a: live(100) })
  expect(closeSnapshot(original, 1, { a: live(150) })).toBe(original)
  expect(closeSnapshot(original, 2, { a: live(150) })).toEqual({ closeMs: 2, prices: { a: live(150) } })
})

it('reports the pre-open window 30 minutes before Monday open and skips Saturday', () => {
  const monday = digestWindow(Date.parse('2026-12-14T14:00:00Z'))
  const saturday = digestWindow(Date.parse('2026-12-12T14:00:00Z'))
  expect(monday.opensInMinutes).toBe(30)
  expect(saturday.opensInMinutes).toBeNull()
  expect(monday.closeMs).toBe(saturday.closeMs)
})
