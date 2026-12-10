import { useEffect } from 'react'
import { View, type DimensionValue } from 'react-native'
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated'
import { useTheme } from '@/constants/spotted-theme'

function useShimmer() {
  const opacity = useSharedValue(0.35)
  useEffect(() => {
    opacity.value = withRepeat(withTiming(0.7, { duration: 900 }), -1, true)
    return () => cancelAnimation(opacity)
  }, [opacity])
  return useAnimatedStyle(() => ({ opacity: opacity.value }))
}

function Line({ width = '100%', height = 14 }: { width?: DimensionValue; height?: number }) {
  const { colors, radius } = useTheme()
  const shimmer = useShimmer()
  return <Animated.View style={[{ width, height, borderRadius: radius.s / 2, backgroundColor: colors.elevated }, shimmer]} />
}

function Circle({ size = 40 }: { size?: number }) {
  const { colors } = useTheme()
  const shimmer = useShimmer()
  return <Animated.View style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.elevated }, shimmer]} />
}

function Block({ height = 120 }: { height?: number }) {
  const { colors, radius } = useTheme()
  const shimmer = useShimmer()
  return <Animated.View style={[{ alignSelf: 'stretch', height, borderRadius: radius.l, backgroundColor: colors.elevated }, shimmer]} />
}

export const Skeleton = { Line, Circle, Block }

export function SkeletonList({ rows = 5, label = 'Loading' }: { rows?: number; label?: string }) {
  const { space } = useTheme()
  return (
    <View accessible accessibilityLabel={label} style={{ gap: space.l }}>
      {Array.from({ length: rows }, (_, row) => (
        <View key={row} style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
          <Circle />
          <View style={{ flex: 1, gap: space.s }}>
            <Line width="55%" />
            <Line width="35%" height={10} />
          </View>
        </View>
      ))}
    </View>
  )
}
