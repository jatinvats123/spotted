import { useFocusEffect, useRouter } from 'expo-router'
import { useCallback } from 'react'

/** Old Wallet tab: the account now lives on the Profile screen. */
export default function WalletRedirect() {
  const router = useRouter()
  useFocusEffect(useCallback(() => {
    router.replace('/profile')
  }, [router]))
  return null
}
