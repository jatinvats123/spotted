import { expect, it } from 'vitest'
import { widgetProps } from './widget-props'

it('fits more spot rows without a portfolio and preserves unavailable PnL', () => {
  const rows = ['A', 'B', 'C', 'D', 'E'].map((symbol) => ({ symbol, priceUsd: 12, changePct: -1 }))
  const now = new Date('2026-12-14T16:00:00Z')
  const empty = widgetProps(rows, null, now)
  const owned = widgetProps(rows, { valueUsd: 100, pnlPct: null }, now)
  expect(empty.rows.map((row) => row.symbol)).toEqual(['A', 'B', 'C', 'D'])
  expect(owned.rows.map((row) => row.symbol)).toEqual(['A', 'B', 'C'])
  expect(owned.portfolio).toEqual({ value: '$100', pnl: '—', gain: null })
  expect(owned.market).toBe('NYSE open')
  expect(owned.updated).toMatch(/^Updated \d\d:\d\d · Data by CoinGecko API$/)
})
