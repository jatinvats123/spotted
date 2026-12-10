import { useEffect } from 'react'
import { ActivityIndicator, View } from 'react-native'
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated'
import { Body } from '@/components/spotted-ui'
import { space, useSpottedTheme } from '@/constants/spotted-theme'

export function Scanning() {
  const colors = useSpottedTheme()
  const position = useSharedValue(0)

  useEffect(() => {
    position.value = withRepeat(withTiming(1, { duration: 850 }), -1, true)
    return () => cancelAnimation(position)
  }, [position])

  const sweep = useAnimatedStyle(() => ({ transform: [{ translateY: position.value * 72 }] }))

  return (
    <View accessibilityLiveRegion="polite" style={{ alignItems: 'center', gap: space.medium }}>
      <View
        accessible={false}
        style={{ width: 108, height: 90, borderWidth: 1, borderColor: colors.edge, borderRadius: 12, padding: 7 }}
      >
        <Animated.View style={[{ height: 2, backgroundColor: colors.accent }, sweep]} />
      </View>
      <ActivityIndicator color={colors.accent} />
      <Body strong>Scanning your photo</Body>
    </View>
  )
}
