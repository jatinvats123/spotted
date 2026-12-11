import { formatPct, type WidgetRow } from '@/features/collection/collection-math'
import { marketStatus } from '@/features/market/market-hours'
import type { SpottedWidgetProps } from './spotted-widget'

export type WidgetPortfolio = { valueUsd: number; pnlPct: number | null }
const usd = (value: number) => '$' + value.toLocaleString('en-US', { maximumFractionDigits: value >= 1 ? 2 : 4 })

export function widgetProps(rows: WidgetRow[], portfolio: WidgetPortfolio | null, now: Date): SpottedWidgetProps {
  return {
    market: marketStatus(now.getTime()).open ? 'NYSE open' : 'NYSE closed',
    portfolio: portfolio ? {
      value: usd(portfolio.valueUsd),
      pnl: formatPct(portfolio.pnlPct),
      gain: portfolio.pnlPct === null ? null : portfolio.pnlPct >= 0,
    } : null,
    rows: rows.slice(0, portfolio ? 3 : 4).map((row) => ({
      symbol: row.symbol,
      price: row.priceUsd === null ? '—' : usd(row.priceUsd),
      change: formatPct(row.changePct),
      up: row.changePct === null ? null : row.changePct >= 0,
    })),
    updated: 'Updated ' + now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) + ' · Data by CoinGecko API',
  }
}
