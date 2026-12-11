import { Redirect } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import { useEffect, useState } from 'react'
import { isOnboarded } from '@/features/onboarding/onboarding-flag'

// Keep the native splash up until we know whether to show onboarding (one AsyncStorage read).
void SplashScreen.preventAutoHideAsync().catch(() => undefined)

export default function HomeScreen() {
  const [onboarded, setOnboarded] = useState<boolean | null>(null)
  useEffect(() => {
    let live = true
    void isOnboarded().then((value) => { if (live) setOnboarded(value) })
    return () => { live = false }
  }, [])
  useEffect(() => {
    if (onboarded !== null) void SplashScreen.hideAsync().catch(() => undefined)
  }, [onboarded])
  if (onboarded === null) return null
  return <Redirect href={onboarded ? '/spot' : '/onboarding'} />
}
