import { describe, expect, it } from 'vitest'
import type { SpotRecord } from '@/features/collection/types'
import { AlertNotice, buildNotice, runAlertCheck } from './alert-check'

const TSLAX = 'XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB'

function spot(partial: Partial<SpotRecord>): SpotRecord {
  return { id: 'a', kind: 'paper', symbol: 'TSLAx', name: 'Tesla xStock', mint: TSLAX, priceUsd: 100, ts: 1, ...partial }
}

function harness(spots: SpotRecord[], price: number | null) {
  let stored = spots
  const sent: AlertNotice[] = []
  const deps = {
    load: async () => stored,
    save: async (next: SpotRecord[]) => { stored = next },
    prices: async (mints: string[]) => Object.fromEntries(mints.map((mint) => [mint, { priceUsd: price, change24h: null }])),
    notify: async (notice: AlertNotice) => { sent.push(notice) },
    now: () => 42,
  }
  return { deps, sent, stored: () => stored }
}

describe('runAlertCheck', () => {
  it('notifies a crossing once and records it', async () => {
    const h = harness([spot({ alert: { thresholdPct: 5 } }), spot({ id: 'b' })], 106)
    expect(await runAlertCheck(h.deps)).toBe(1)
    expect(h.sent[0].title).toBe('TSLAx is up 6.0% since you spotted it')
    expect(h.stored()[0].alert).toEqual({ thresholdPct: 5, firedAt: 42, firedDirection: 'up' })
    expect(await runAlertCheck(h.deps)).toBe(0)
  })

  it('does nothing below the threshold, without alerts, or without a price', async () => {
    expect(await runAlertCheck(harness([spot({ alert: { thresholdPct: 5 } })], 103).deps)).toBe(0)
    expect(await runAlertCheck(harness([spot({})], 200).deps)).toBe(0)
    expect(await runAlertCheck(harness([spot({ alert: { thresholdPct: 5 } })], null).deps)).toBe(0)
  })
})

describe('buildNotice', () => {
  it('describes a drop', () => {
    const notice = buildNotice(spot({ ts: new Date(2026, 11, 11, 12).getTime() }), 90, 'down')
    expect(notice.title).toBe('TSLAx is down 10.0% since you spotted it')
    expect(notice.body).toBe('Now $90 · spotted at $100 on Dec 11. Data by CoinGecko.')
  })
})
