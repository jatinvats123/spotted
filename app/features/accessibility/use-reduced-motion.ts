import { useEffect, useState } from 'react'
import { AccessibilityInfo } from 'react-native'
import { useReducedMotion } from 'react-native-reanimated'

export function useReducedMotionPreference(enabled = true) {
  const initial = useReducedMotion()
  const [reduced, setReduced] = useState(initial)
  useEffect(() => {
    if (!enabled) return
    let active = true
    let changed = false
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (value) => {
      changed = true
      setReduced(value)
    })
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (active && !changed) setReduced(value)
    }).catch(() => undefined)
    return () => {
      active = false
      subscription.remove()
    }
  }, [enabled])
  return reduced
}
