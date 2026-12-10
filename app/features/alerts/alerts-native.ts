import * as BackgroundTask from 'expo-background-task'
import * as Notifications from 'expo-notifications'
import { AndroidImportance } from 'expo-notifications'
import * as TaskManager from 'expo-task-manager'
import { Platform } from 'react-native'
import { uniqueMints, widgetRows } from '@/features/collection/collection-math'
import { loadSpots, saveSpots } from '@/features/collection/storage'
import type { LivePrices } from '@/features/collection/types'
import { updateSpottedWidget } from '@/features/widget/update-widget'
import { getCollectionPrices } from '@/services/collection-api'
import { AlertNotice, runAlertCheck } from './alert-check'

/**
 * Local price alerts: no push server. A WorkManager job (via expo-background-task, at least every
 * 15 minutes, when Android allows) prices the collection with CoinGecko data, posts a local
 * notification per new threshold crossing, and refreshes the home-screen widget.
 */

export const PRICE_ALERT_TASK = 'spotted-price-alerts'
const CHANNEL_ID = 'price-alerts'

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
})

async function notify(notice: AlertNotice) {
  await Notifications.scheduleNotificationAsync({
    content: { title: notice.title, body: notice.body, data: { spotId: notice.spotId, rwaId: notice.rwaId ?? null } },
    trigger: Platform.OS === 'android' ? { channelId: CHANNEL_ID } : null,
  })
}

/** Price everything once, alert on crossings, refresh the widget. Safe to call from any context. */
export async function checkPricesNow(): Promise<number> {
  const spots = await loadSpots()
  if (spots.length === 0) return 0
  const prices: LivePrices = await getCollectionPrices(uniqueMints(spots))
  await updateSpottedWidget(widgetRows(spots, prices)).catch(() => undefined)
  const granted = (await Notifications.getPermissionsAsync()).granted
  if (!granted) return 0
  return runAlertCheck({ load: loadSpots, save: saveSpots, prices: async () => prices, notify })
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
export async function enableAlerts(): Promise<EnableAlertsResult> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'Price alerts',
      description: 'When something you spotted moves past your alert',
      importance: AndroidImportance.HIGH,
    })
  }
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

export function addAlertTapListener(open: (rwaId: string | null) => void) {
  return Notifications.addNotificationResponseReceivedListener((response) => {
    const rwaId = response.notification.request.content.data?.rwaId
    open(typeof rwaId === 'string' ? rwaId : null)
  })
}
