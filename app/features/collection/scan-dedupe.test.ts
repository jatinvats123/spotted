import { describe, expect, it } from 'vitest'
import { SCAN_DEDUPE_MS, shouldAddScan } from './scan-dedupe'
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
