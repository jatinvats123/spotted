import { useEffect } from 'react'
import { useWindowDimensions, View } from 'react-native'
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withSpring, withTiming } from 'react-native-reanimated'
import { useTheme } from '@/constants/spotted-theme'
import { useReducedMotionPreference } from '@/features/accessibility/use-reduced-motion'

const ARM = 36
const STROKE = 4

/** The box the corners frame: 72% of the width, 46% of the height, centred. */
export function viewfinderBox(width: number, height: number) {
  const w = width * 0.72
  const h = height * 0.46
  return { left: (width - w) / 2, top: (height - h) / 2, width: w, height: h }
}

/**
 * Four accent corner brackets. Idle: a slow breathing scale (1 → 1.03, 1.6 s).
 * `locked`: the corners spring tight around the box while a photo is identified.
 */
export function Viewfinder({ locked, height }: { locked: boolean; height: number }) {
  const { colors } = useTheme()
  const { width } = useWindowDimensions()
  const box = viewfinderBox(width, height)
  const breathe = useSharedValue(1)
  const tight = useSharedValue(0)
  const reduced = useReducedMotionPreference()

  useEffect(() => {
    if (reduced) {
      cancelAnimation(breathe)
      breathe.value = 1
      tight.value = locked ? 1 : 0
    } else if (locked) {
      cancelAnimation(breathe)
      breathe.value = withTiming(1, { duration: 120 })
      tight.value = withSpring(1, { damping: 12, stiffness: 220 })
    } else {
      tight.value = withTiming(0, { duration: 200 })
      breathe.value = withRepeat(withTiming(1.03, { duration: 800, easing: Easing.inOut(Easing.quad) }), -1, true)
    }
    return () => cancelAnimation(breathe)
  }, [locked, breathe, reduced, tight])

  const frame = useAnimatedStyle(() => ({ transform: [{ scale: breathe.value * (1 - 0.08 * tight.value) }] }))

  const corner = { position: 'absolute' as const, width: ARM, height: ARM, borderColor: colors.accent }
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', ...box }, frame]}>
      <View style={[corner, { top: 0, left: 0, borderTopWidth: STROKE, borderLeftWidth: STROKE, borderTopLeftRadius: 14 }]} />
      <View style={[corner, { top: 0, right: 0, borderTopWidth: STROKE, borderRightWidth: STROKE, borderTopRightRadius: 14 }]} />
      <View style={[corner, { bottom: 0, left: 0, borderBottomWidth: STROKE, borderLeftWidth: STROKE, borderBottomLeftRadius: 14 }]} />
      <View style={[corner, { bottom: 0, right: 0, borderBottomWidth: STROKE, borderRightWidth: STROKE, borderBottomRightRadius: 14 }]} />
    </Animated.View>
  )
}
