import { describe, expect, it, vi } from 'vitest'
import { addRecognizedScans, SCAN_DEDUPE_MS, shouldAddScan } from './scan-dedupe'
import type { SpotRecord } from './types'

const now = 1_800_000_000_000

function spot(rwaId: string, ageMs: number): SpotRecord {
  return { id: 'x', kind: 'scan', symbol: 'TSLAx', name: 'Tesla xStock', mint: 'm', rwaId, priceUsd: 1, ts: now - ageMs }
}

describe('shouldAddScan', () => {
  it('adds to an empty collection', () => {
    expect(shouldAddScan([], 'tesla', now)).toBe(true)
  })
  it('skips a repeat of the newest item within 10 minutes', () => {
    expect(shouldAddScan([spot('tesla', 60_000)], 'tesla', now)).toBe(false)
  })
  it('adds the same stock again after 10 minutes', () => {
    expect(shouldAddScan([spot('tesla', SCAN_DEDUPE_MS)], 'tesla', now)).toBe(true)
  })
  it('adds a different stock', () => {
    expect(shouldAddScan([spot('apple', 1000)], 'tesla', now)).toBe(true)
  })
  it('only compares against the newest item', () => {
    expect(shouldAddScan([spot('apple', 1000), spot('tesla', 2000)], 'tesla', now)).toBe(true)
  })
})

it('saves each new stock from a multi scan once, including a stock without a Solana mint', () => {
  const fresh = { ...spot('microsoft', 0), rwaId: 'microsoft', mint: null }
  const recent = { ...spot('apple', 1000), rwaId: 'apple' }
  const older = { ...spot('tesla', SCAN_DEDUPE_MS), rwaId: 'tesla' }
  const add = vi.fn((record) => ({ ...record, id: 'added' }))
  addRecognizedScans({ items: [recent, older], add }, [fresh, recent, fresh, older], now)
  expect(add.mock.calls.map(([record]) => [record.rwaId, record.ts])).toEqual([
    ['tesla', now], ['microsoft', now],
  ])
})
