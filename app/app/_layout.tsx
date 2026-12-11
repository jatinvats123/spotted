import { Href, Stack, useRouter } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useEffect } from 'react'
import { AppState } from 'react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import 'react-native-reanimated'
import { AppProviders } from '@/components/app-providers'
// Importing this defines the background price-alert task at startup, so WorkManager runs can find it.
import { addAlertTapListener, checkPricesNow, ensureBackgroundCheck } from '@/features/alerts/alerts-native'
import { useCollection } from '@/features/collection/collection-provider'
import { useTheme } from '@/constants/spotted-theme'

/** Opens the right screen from an alert, and re-checks prices whenever the app returns to the foreground. */
function AlertsBridge() {
  const router = useRouter()
  const { reload } = useCollection()
  useEffect(() => {
    const tap = addAlertTapListener((rwaId) => router.push(rwaId ? (`/stock/${rwaId}` as Href) : '/collection'))
    void ensureBackgroundCheck().catch(() => undefined)
    const foreground = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return
      // The background task may have written alert state; reload so in-memory state doesn't overwrite it.
      void checkPricesNow().catch(() => undefined).finally(() => { void reload() })
    })
    return () => {
      tap.remove()
      foreground.remove()
    }
  }, [router, reload])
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
