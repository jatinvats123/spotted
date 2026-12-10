import { type PropsWithChildren, useEffect, useState } from 'react'
import { Modal, Pressable, View } from 'react-native'
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTheme } from '@/constants/spotted-theme'
import { H2 } from './text'

/** A bottom sheet: scrim fades in, content springs up. Closes on scrim tap and Android back. */
export function Sheet({ visible, onClose, title, children }: PropsWithChildren<{ visible: boolean; onClose: () => void; title?: string }>) {
  const { colors, radius, space } = useTheme()
  const insets = useSafeAreaInsets()
  const [mounted, setMounted] = useState(visible)
  const progress = useSharedValue(0)

  // Mount as soon as the sheet opens (state adjusted during render, not in an effect).
  if (visible && !mounted) setMounted(true)

  useEffect(() => {
    if (visible) {
      progress.value = withSpring(1, { damping: 22, stiffness: 220, mass: 0.9 })
    } else if (mounted) {
      progress.value = withTiming(0, { duration: 180 }, (finished) => {
        if (finished) runOnJS(setMounted)(false)
      })
    }
  }, [visible, mounted, progress])

  const scrim = useAnimatedStyle(() => ({ opacity: Math.min(1, progress.value) }))
  const panel = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - progress.value) * 480 }] }))

  if (!mounted) return null
  return (
    <Modal transparent visible statusBarTranslucent animationType="none" onRequestClose={onClose}>
      <Animated.View style={[{ flex: 1, backgroundColor: colors.scrim, justifyContent: 'flex-end' }, scrim]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }} />
        <Animated.View
          accessibilityViewIsModal
          style={[{
            backgroundColor: colors.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl,
            paddingHorizontal: space.l, paddingTop: space.s, paddingBottom: insets.bottom + space.l, gap: space.l,
            borderWidth: 1, borderBottomWidth: 0, borderColor: colors.hairline,
          }, panel]}
        >
          <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.hairline, marginBottom: space.xs }} />
          {title ? <H2>{title}</H2> : null}
          {children}
        </Animated.View>
      </Animated.View>
    </Modal>
  )
}
