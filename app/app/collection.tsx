import { useFocusEffect, useRouter } from 'expo-router'
import { useCallback } from 'react'

/** Old Collection route (alert links and old deep links): now Portfolio → Spotted. Root-level because hidden tab routes do not receive deep links. */
export default function CollectionRedirect() {
  const router = useRouter()
  useFocusEffect(useCallback(() => {
    router.replace({ pathname: '/portfolio', params: { segment: 'spotted' } })
  }, [router]))
  return null
}
