import * as Notifications from 'expo-notifications'
import { Stack, useRootNavigationState, useRouter } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useEffect, useRef } from 'react'
import { AppState } from 'react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import 'react-native-reanimated'
import { AppProviders } from '@/components/app-providers'
// Importing this defines the background price-alert task at startup, so WorkManager runs can find it.
import { checkPricesNow, ensureBackgroundCheck, registerAlertNotifications } from '@/features/alerts/alerts-native'
import { notificationHref } from '@/features/alerts/notification-route'
import { useCollection } from '@/features/collection/collection-provider'
import { useTheme } from '@/constants/spotted-theme'

/** Opens the right screen from an alert, and re-checks prices whenever the app returns to the foreground. */
function AlertsBridge() {
  const router = useRouter()
  const navigationReady = !!useRootNavigationState()?.key
  const handled = useRef<string>(undefined)
  const { reload } = useCollection()
  useEffect(() => {
    void registerAlertNotifications().catch(() => undefined)
    void ensureBackgroundCheck().catch(() => undefined)
    const foreground = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return
      // The background task may have written alert state; reload so in-memory state doesn't overwrite it.
      void checkPricesNow().catch(() => undefined).finally(() => { void reload().catch(() => undefined) })
    })
    return () => {
      foreground.remove()
    }
  }, [reload])
  useEffect(() => {
    if (!navigationReady) return
    let alive = true
    function open(response: Notifications.NotificationResponse | null) {
      if (!alive || !response) return
      const request = response.notification.request
      const key = request.identifier + ':' + response.actionIdentifier
      if (key === handled.current) return
      handled.current = key
      const href = notificationHref(response.actionIdentifier, request.content.data ?? {})
      if (!href) return
      router.push(href)
      void Notifications.clearLastNotificationResponseAsync().catch(() => undefined)
    }
    const tap = Notifications.addNotificationResponseReceivedListener(open)
    void Notifications.getLastNotificationResponseAsync().then(open).catch(() => undefined)
    return () => { alive = false; tap.remove() }
  }, [navigationReady, router])
  return null
}

export default function RootLayout() {
  const { colors, scheme } = useTheme()
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.background }}>
      <AppProviders>
        <AlertsBridge />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }} />
        <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      </AppProviders>
    </GestureHandlerRootView>
  )
}
