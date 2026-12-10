import { useEffect } from 'react'
import { View } from 'react-native'
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated'
import { BodyStrong, Caption } from '@/components/ui'
import { useTheme } from '@/constants/spotted-theme'

const BOX = 120

/** The viewfinder mark with a sweeping scan line while the photo is identified. */
export function Scanning() {
  const { colors, space } = useTheme()
  const position = useSharedValue(0)

  useEffect(() => {
    position.value = withRepeat(withTiming(1, { duration: 900 }), -1, true)
    return () => cancelAnimation(position)
  }, [position])

  const sweep = useAnimatedStyle(() => ({ transform: [{ translateY: position.value * (BOX - 24) }] }))
  const corner = { position: 'absolute' as const, width: 28, height: 28, borderColor: colors.accent }

  return (
    <View accessibilityLiveRegion="polite" style={{ alignItems: 'center', gap: space.l }}>
      <View accessible={false} style={{ width: BOX, height: BOX, padding: 12 }}>
        <View style={[corner, { top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 10 }]} />
        <View style={[corner, { top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 10 }]} />
        <View style={[corner, { bottom: 0, left: 0, borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: 10 }]} />
        <View style={[corner, { bottom: 0, right: 0, borderBottomWidth: 4, borderRightWidth: 4, borderBottomRightRadius: 10 }]} />
        <Animated.View style={[{ height: 3, borderRadius: 2, backgroundColor: colors.accent }, sweep]} />
      </View>
      <View style={{ alignItems: 'center', gap: space.xs }}>
        <BodyStrong>Spotting the brand…</BodyStrong>
        <Caption muted>Matching it to tokenized stocks</Caption>
      </View>
    </View>
  )
}
