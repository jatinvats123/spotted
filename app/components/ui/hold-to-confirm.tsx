import * as Haptics from 'expo-haptics'
import { useEffect, useRef, useState } from 'react'
import { AccessibilityInfo, Pressable, Text, View } from 'react-native'
import Animated, { cancelAnimation, Easing, ReduceMotion, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { useTheme, withAlpha } from '@/constants/spotted-theme'

/**
 * A primary button that confirms only after being held for `durationMs`.
 * A fill sweeps left to right while held; releasing early cancels. Screen readers confirm on activation.
 */
export function HoldToConfirm({
  label, onConfirm, disabled = false, durationMs = 700, demo = false,
}: { label: string; onConfirm: () => void; disabled?: boolean; durationMs?: number; demo?: boolean }) {
  const { colors, radius, space, type } = useTheme()
  const progress = useSharedValue(0)
  const [screenReader, setScreenReader] = useState(false)
  const done = useRef(false)

  useEffect(() => {
    void AccessibilityInfo.isScreenReaderEnabled().then(setScreenReader).catch(() => undefined)
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', setScreenReader)
    return () => sub.remove()
  }, [])

  const complete = () => {
    if (done.current) return
    done.current = true
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined)
    if (!demo) onConfirm()
    // Let the filled state show briefly, then reset for the next hold.
    setTimeout(() => {
      done.current = false
      progress.value = withTiming(0, { duration: 200 })
    }, demo ? 500 : 900)
  }

  const start = () => {
    if (disabled) return
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined)
    // The duration gates confirmation, so the system motion setting cannot shorten the hold.
    progress.value = withTiming(1, { duration: durationMs, easing: Easing.linear, reduceMotion: ReduceMotion.Never }, (finished) => {
      if (finished) runOnJS(complete)()
    })
  }

  const cancel = () => {
    if (done.current) return
    cancelAnimation(progress)
    progress.value = withTiming(0, { duration: 160 })
  }

  const fill = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` }))

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint="Press and hold to confirm"
      accessibilityState={{ disabled }}
      accessibilityActions={[{ name: 'activate' }]}
      onAccessibilityAction={(event) => { if (event.nativeEvent.actionName === 'activate' && !disabled) complete() }}
      disabled={disabled}
      onPressIn={screenReader ? undefined : start}
      onPressOut={screenReader ? undefined : cancel}
      onPress={screenReader ? complete : undefined}
      style={{
        minHeight: 56, borderRadius: radius.m, overflow: 'hidden', justifyContent: 'center', alignItems: 'center',
        backgroundColor: withAlpha(colors.accent, 0.35), opacity: disabled ? 0.45 : 1,
      }}
    >
      <Animated.View style={[{ position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: colors.accent }, fill]} />
      <View style={{ maxWidth: '100%', paddingHorizontal: space.xl, paddingVertical: space.xs }}>
        <Text maxFontSizeMultiplier={1.3} style={[type.bodyStrong, { color: colors.onAccent, textAlign: 'center' }]}>{label}</Text>
      </View>
    </Pressable>
  )
}
