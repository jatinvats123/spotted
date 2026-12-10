import { describe, expect, it } from 'vitest'
import { alertCrossing, changeSince, formatPct, summarize, uniqueMints, widgetRows } from './collection-math'
import { isSpotRecord, parseSpots } from './storage'
import type { SpotRecord } from './types'

const TSLAX = 'XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB'
const SKR = 'SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3'

function spot(partial: Partial<SpotRecord>): SpotRecord {
  return { id: 'a', kind: 'scan', symbol: 'TSLAx', name: 'Tesla xStock', mint: TSLAX, priceUsd: 100, ts: 1, ...partial }
}

describe('changeSince', () => {
  it('is percent from the spotted price', () => {
    expect(changeSince(100, 110)).toBeCloseTo(10)
    expect(changeSince(100, 95)).toBeCloseTo(-5)
  })

  it('is null without both prices', () => {
    expect(changeSince(null, 110)).toBeNull()
    expect(changeSince(100, null)).toBeNull()
    expect(changeSince(100, undefined)).toBeNull()
    expect(changeSince(0, 1)).toBeNull()
  })
})

describe('summarize', () => {
  it('averages over priced spots and finds the best', () => {
    const spots = [spot({ id: 'a', priceUsd: 100 }), spot({ id: 'b', mint: SKR, priceUsd: 1 }), spot({ id: 'c', priceUsd: null })]
    const summary = summarize(spots, { [TSLAX]: { priceUsd: 110, change24h: null }, [SKR]: { priceUsd: 0.9, change24h: null } })
    expect(summary.count).toBe(3)
    expect(summary.pricedCount).toBe(3 - 1)
    expect(summary.avgChangePct).toBeCloseTo((10 - 10) / 2)
    expect(summary.best?.spot.id).toBe('a')
  })

  it('handles no prices', () => {
    expect(summarize([spot({})], undefined)).toEqual({ count: 1, pricedCount: 0, avgChangePct: null, best: null })
  })
})

describe('alertCrossing', () => {
  it('fires once per direction at the threshold', () => {
    const watched = spot({ alert: { thresholdPct: 5 } })
    expect(alertCrossing(watched, 104)).toBeNull()
    expect(alertCrossing(watched, 105)).toBe('up')
    expect(alertCrossing(spot({ alert: { thresholdPct: 5, firedDirection: 'up' } }), 107)).toBeNull()
    expect(alertCrossing(spot({ alert: { thresholdPct: 5, firedDirection: 'up' } }), 94)).toBe('down')
  })

  it('never fires without an alert or price', () => {
    expect(alertCrossing(spot({}), 200)).toBeNull()
    expect(alertCrossing(spot({ alert: { thresholdPct: 5 } }), null)).toBeNull()
  })
})

describe('uniqueMints and widgetRows', () => {
  const spots = [spot({ id: '1' }), spot({ id: '2', mint: SKR, symbol: 'SKR' }), spot({ id: '3' })]

  it('de-duplicates mints in order', () => {
    expect(uniqueMints(spots)).toEqual([TSLAX, SKR])
    expect(uniqueMints(spots, 1)).toEqual([TSLAX])
  })

  it('builds widget rows from the newest distinct spots', () => {
    const rows = widgetRows(spots, { [TSLAX]: { priceUsd: 120, change24h: 1 } })
    expect(rows).toEqual([
      { symbol: 'TSLAx', priceUsd: 120, changePct: 20 },
      { symbol: 'SKR', priceUsd: null, changePct: null },
    ])
  })
})

describe('storage parsing', () => {
  it('keeps valid records and drops junk', () => {
    const raw = JSON.stringify([spot({}), { id: 'x' }, spot({ id: 'b', mint: 'bad' }), 42])
    expect(parseSpots(raw).map((s) => s.id)).toEqual(['a'])
    expect(parseSpots('not json')).toEqual([])
    expect(parseSpots(null)).toEqual([])
    expect(isSpotRecord(spot({ kind: 'buy', amount: 0.01, signature: 'sig' }))).toBe(true)
  })
})

describe('formatPct', () => {
  it('signs and rounds', () => {
    expect(formatPct(2.345)).toBe('+2.3%')
    expect(formatPct(-0.04)).toBe('−0.0%')
    expect(formatPct(null)).toBe('—')
  })
})
