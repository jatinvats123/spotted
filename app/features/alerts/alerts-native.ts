import AsyncStorage from '@react-native-async-storage/async-storage'
import * as BackgroundTask from 'expo-background-task'
import * as Notifications from 'expo-notifications'
import { AndroidImportance } from 'expo-notifications'
import * as TaskManager from 'expo-task-manager'
import { Platform } from 'react-native'
import { changeSince, formatPct, uniqueMints, widgetRows } from '@/features/collection/collection-math'
import { loadSpots, saveSpots } from '@/features/collection/storage'
import type { LivePrices, SpotRecord } from '@/features/collection/types'
import { updateSpottedWidget } from '@/features/widget/update-widget'
import { getCollectionPrices } from '@/services/collection-api'
import { type AlertNotice, buildNotice, runAlertCheck } from './alert-check'
import { type CloseSnapshot, closeSnapshot, digestChanges, digestWindow } from './digest'

/**
 * Local price alerts: no push server. A WorkManager job (via expo-background-task, at least every
 * 15 minutes, when Android allows) prices the collection with CoinGecko data, posts a local
 * notification per new threshold crossing, and refreshes the home-screen widget.
 */

export const PRICE_ALERT_TASK = 'spotted-price-alerts'
const CHANNEL_ID = 'price-alerts'
const ALERT_CATEGORY = 'price-alert'
const DIGEST_CHANNEL = 'digest'
const SNAPSHOT_KEY = 'spotted:close-snapshot:v1'
const DIGEST_SENT_KEY = 'spotted:digest-sent:v1'
const DIGEST_ENABLED_KEY = 'spotted:digest-enabled:v1'
let configured: Promise<void> | undefined
let pendingCheck: Promise<number> | undefined

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
})

async function notify(notice: AlertNotice) {
  await registerAlertNotifications()
  await Notifications.scheduleNotificationAsync({
    content: {
      title: notice.title, body: notice.body, categoryIdentifier: ALERT_CATEGORY,
      data: { spotId: notice.spotId, mint: notice.mint, rwaId: notice.rwaId ?? null, symbol: notice.symbol },
    },
    trigger: Platform.OS === 'android' ? { channelId: CHANNEL_ID } : null,
  })
}

async function notifyDigest(title: string, body: string) {
  await registerAlertNotifications()
  await Notifications.scheduleNotificationAsync({
    content: { title, body, categoryIdentifier: DIGEST_CHANNEL, data: { digest: true } },
    trigger: Platform.OS === 'android' ? { channelId: DIGEST_CHANNEL } : null,
  })
}

export async function digestEnabled() {
  return (await AsyncStorage.getItem(DIGEST_ENABLED_KEY)) !== '0'
}

export async function setDigestEnabled(enabled: boolean) {
  await AsyncStorage.setItem(DIGEST_ENABLED_KEY, enabled ? '1' : '0')
}

function parseSnapshot(raw: string | null): CloseSnapshot | null {
  try {
    const data: CloseSnapshot | null = raw ? JSON.parse(raw) : null
    return typeof data?.closeMs === 'number' && data.prices && typeof data.prices === 'object' ? data : null
  } catch {
    return null
  }
}

async function checkDigest(spots: SpotRecord[], prices: LivePrices, now: number) {
  const { closeMs, opensInMinutes } = digestWindow(now)
  if (closeMs === null) return
  const previous = parseSnapshot(await AsyncStorage.getItem(SNAPSHOT_KEY))
  const snapshot = closeSnapshot(previous, closeMs, prices)
  if (snapshot !== previous) await AsyncStorage.setItem(SNAPSHOT_KEY, JSON.stringify(snapshot))
  if (opensInMinutes === null || !await digestEnabled()) return
  const key = String(closeMs)
  if (await AsyncStorage.getItem(DIGEST_SENT_KEY) === key) return
  const changes = digestChanges(spots, snapshot.prices, prices)
  if (!changes) return
  await notifyDigest(
    `NYSE opens in ${opensInMinutes} min`,
    `Your spots moved ${formatPct(changes.average)} while Wall St was closed. Biggest: ${changes.biggest.symbol} ${formatPct(changes.biggest.change)}. Data by CoinGecko.`,
  )
  await AsyncStorage.setItem(DIGEST_SENT_KEY, key)
}

/** Price everything once, alert on crossings, refresh the widget. Safe to call from any context. */
export function checkPricesNow(): Promise<number> {
  pendingCheck ??= checkPrices().finally(() => { pendingCheck = undefined })
  return pendingCheck
}

async function checkPrices(): Promise<number> {
  const spots = await loadSpots()
  const mints = uniqueMints(spots)
  if (mints.length === 0) {
    await updateSpottedWidget([]).catch(() => undefined)
    return 0
  }
  const prices: LivePrices = await getCollectionPrices(mints)
  await updateSpottedWidget(widgetRows(spots, prices, 4)).catch(() => undefined)
  const granted = (await Notifications.getPermissionsAsync()).granted
  if (!granted) return 0
  const sent = await runAlertCheck({ load: loadSpots, save: saveSpots, prices: async () => prices, notify })
  await checkDigest(spots, prices, Date.now())
  return sent
}

export async function sendTestNotifications(): Promise<string> {
  if (!__DEV__) throw new Error('Unavailable in this build.')
  if (await enableAlerts() === 'denied') throw new Error('Turn on price alert permission first.')
  const spots = await loadSpots()
  if (!spots.length) throw new Error('Spot a token with a live price first.')
  const prices = await getCollectionPrices(uniqueMints(spots))
  const spot = spots.find((item) => item.mint && changeSince(item.priceUsd, prices[item.mint]?.priceUsd) !== null)
  const price = spot?.mint ? prices[spot.mint]?.priceUsd : null
  const baseline: LivePrices = Object.fromEntries([...spots].reverse().flatMap((item) => item.mint
    ? [[item.mint, { priceUsd: item.priceUsd, change24h: null }] as const]
    : []))
  const summary = digestChanges(spots, baseline, prices)
  const change = spot ? changeSince(spot.priceUsd, price) : null
  if (!spot || price == null || change === null || !summary) throw new Error('A live spot price is unavailable. Try again shortly.')
  await notify(buildNotice(spot, price, change >= 0 ? 'up' : 'down'))
  await notifyDigest('Market-open digest preview',
    `Your spots moved ${formatPct(summary.average)} since you spotted them. Biggest: ${summary.biggest.symbol} ${formatPct(summary.biggest.change)}. Data by CoinGecko.`)
  return 'Test notifications sent.'
}
// Must be defined at module scope so the headless JS run started by WorkManager finds it.
TaskManager.defineTask(PRICE_ALERT_TASK, async () => {
  try {
    await checkPricesNow()
    return BackgroundTask.BackgroundTaskResult.Success
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed
  }
})

export type EnableAlertsResult = 'enabled' | 'denied' | 'unavailable'

/** Ask for notification permission (Android 13+) and make sure the background check is scheduled. */
async function configureAlertNotifications() {
  const options = { opensAppToForeground: true }
  await Promise.all([
    Notifications.setNotificationCategoryAsync(ALERT_CATEGORY, [
      { identifier: 'buy', buttonTitle: 'Buy more', options },
      { identifier: 'open', buttonTitle: 'Open', options },
    ]),
    Notifications.setNotificationCategoryAsync(DIGEST_CHANNEL, [
      { identifier: 'open-portfolio', buttonTitle: 'See portfolio', options },
    ]),
  ])
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'Price alerts',
      description: 'When something you spotted moves past your alert',
      importance: AndroidImportance.HIGH,
    })
    await Notifications.setNotificationChannelAsync(DIGEST_CHANNEL, {
      name: 'Market-open digest',
      description: 'See how your spots moved before the NYSE opens',
      importance: AndroidImportance.DEFAULT,
    })
  }
}

export function registerAlertNotifications() {
  configured ??= configureAlertNotifications().catch((error: unknown) => {
    configured = undefined
    throw error
  })
  return configured
}

export async function enableAlerts(): Promise<EnableAlertsResult> {
  await registerAlertNotifications()
  let permission = await Notifications.getPermissionsAsync()
  if (!permission.granted && permission.canAskAgain) permission = await Notifications.requestPermissionsAsync()
  if (!permission.granted) return 'denied'
  await ensureBackgroundCheck()
  return 'enabled'
}

export async function ensureBackgroundCheck(): Promise<boolean> {
  if ((await BackgroundTask.getStatusAsync()) !== BackgroundTask.BackgroundTaskStatus.Available) return false
  if (!(await TaskManager.isTaskRegisteredAsync(PRICE_ALERT_TASK))) {
    await BackgroundTask.registerTaskAsync(PRICE_ALERT_TASK, { minimumInterval: 15 })
  }
  return true
}
