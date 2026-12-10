import { Platform } from 'react-native'
import { formatPct, type WidgetRow } from '@/features/collection/collection-math'
import { SpottedWidget, type SpottedWidgetProps } from './spotted-widget'

const usd = (value: number) => '$' + value.toLocaleString('en-US', { maximumFractionDigits: value >= 100 ? 2 : value >= 1 ? 2 : 4 })

export function widgetProps(rows: WidgetRow[], now = new Date()): SpottedWidgetProps {
  return {
    rows: rows.map((row) => ({
      symbol: row.symbol,
      price: row.priceUsd === null ? '—' : usd(row.priceUsd),
      change: formatPct(row.changePct),
      up: row.changePct === null ? null : row.changePct >= 0,
    })),
    updated: 'Since you spotted · ' + now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }),
  }
}

/** Pushes the newest spots to the Android home-screen widget (no-op elsewhere). */
export async function updateSpottedWidget(rows: WidgetRow[]): Promise<void> {
  if (Platform.OS !== 'android') return
  SpottedWidget.updateSnapshot(widgetProps(rows))
}
