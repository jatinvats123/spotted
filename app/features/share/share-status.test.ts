import { expect, it } from 'vitest'
import { shareStatusText } from './share-status'

it('prints only a supported price, PnL, or fair-price line', () => {
  expect(shareStatusText({ kind: 'spotted', changePct: 2.25, timestamp: new Date(2026, 11, 11, 12).getTime() }))
    .toBe('+2.3% since I spotted it on Dec 11')
  expect(shareStatusText({ kind: 'owned', pnlPct: -2.5 })).toBe('Down 2.5% since I bought')
  expect(shareStatusText({ kind: 'fresh', verdict: 'fair' })).toBe('Fair price check: Fair price')
  expect(shareStatusText({ kind: 'owned', pnlPct: null })).toBeNull()
  expect(shareStatusText({ kind: 'fresh', verdict: null })).toBeNull()
})
