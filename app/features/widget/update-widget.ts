import AsyncStorage from '@react-native-async-storage/async-storage'
import { Platform } from 'react-native'
import type { WidgetRow } from '@/features/collection/collection-math'
import { SpottedWidget } from './spotted-widget'
import { widgetProps, type WidgetPortfolio } from './widget-props'

const ROWS_KEY = 'spotted:widget-rows:v1'
const PORTFOLIO_KEY = 'spotted:widget-portfolio:v1'
type SavedPortfolio = { address: string; summary: WidgetPortfolio }
let updates = Promise.resolve()

async function stored<T>(key: string): Promise<T | null> {
  const raw = await AsyncStorage.getItem(key)
  try {
    return raw ? JSON.parse(raw) as T : null
  } catch {
    return null
  }
}

function updateWidget(save: () => Promise<void>) {
  if (Platform.OS !== 'android') return Promise.resolve()
  const updating = updates.then(async () => {
    await save()
    const [rows, portfolio] = await Promise.all([
      stored<WidgetRow[]>(ROWS_KEY),
      stored<SavedPortfolio>(PORTFOLIO_KEY),
    ])
    SpottedWidget.updateSnapshot(widgetProps(rows ?? [], portfolio?.summary ?? null, new Date()))
  })
  updates = updating.catch(() => undefined)
  return updating
}

export function updateSpottedWidget(rows: WidgetRow[]) {
  return updateWidget(() => AsyncStorage.setItem(ROWS_KEY, JSON.stringify(rows)))
}

export function updateWidgetPortfolio(address: string, summary: WidgetPortfolio) {
  return updateWidget(() => AsyncStorage.setItem(PORTFOLIO_KEY, JSON.stringify({ address, summary })))
}

export function syncWidgetPortfolioAddress(address: string | undefined) {
  return updateWidget(async () => {
    const current = await stored<SavedPortfolio>(PORTFOLIO_KEY)
    if (current && current.address !== address) await AsyncStorage.removeItem(PORTFOLIO_KEY)
  })
}
