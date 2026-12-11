import { useEffect } from 'react'
import { View } from 'react-native'
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated'
import Svg, { Path } from 'react-native-svg'
import { useTheme } from '@/constants/spotted-theme'

/** The Spotted mark: four viewfinder corners around a dot. `animated` breathes the corners in and out. */
export function BrandMark({ size = 96, animated = false }: { size?: number; animated?: boolean }) {
  const { colors } = useTheme()
  const t = useSharedValue(0)
  useEffect(() => {
    if (!animated) return
    t.value = withRepeat(withTiming(1, { duration: 900, easing: Easing.inOut(Easing.cubic) }), -1, true)
    return () => cancelAnimation(t)
  }, [animated, t])

  const corner = size * 0.32
  const stroke = Math.max(3, size * 0.08)
  const shift = size * 0.07
  const arm = `M${stroke / 2},${corner} L${stroke / 2},${stroke / 2 + stroke} Q${stroke / 2},${stroke / 2} ${stroke / 2 + stroke},${stroke / 2} L${corner},${stroke / 2}`

  const corners = [
    { key: 'tl', rotate: '0deg', top: 0, left: 0, dx: -1, dy: -1 },
    { key: 'tr', rotate: '90deg', top: 0, left: size - corner, dx: 1, dy: -1 },
    { key: 'br', rotate: '180deg', top: size - corner, left: size - corner, dx: 1, dy: 1 },
    { key: 'bl', rotate: '270deg', top: size - corner, left: 0, dx: -1, dy: 1 },
  ] as const

  return (
    <View accessible accessibilityLabel="Spotted" style={{ width: size, height: size }}>
      {corners.map((c) => (
        <Corner key={c.key} t={t} shift={shift} rotate={c.rotate} top={c.top} left={c.left} dx={c.dx} dy={c.dy} corner={corner} stroke={stroke} arm={arm} color={colors.accent} />
      ))}
      <View
        style={{
          position: 'absolute', left: size * 0.37, top: size * 0.37, width: size * 0.26, height: size * 0.26,
          borderRadius: size * 0.13, backgroundColor: colors.accent,
        }}
      />
    </View>
  )
}

function Corner({ t, shift, rotate, top, left, dx, dy, corner, stroke, arm, color }: {
  t: { value: number }
  shift: number
  rotate: string
  top: number
  left: number
  dx: number
  dy: number
  corner: number
  stroke: number
  arm: string
  color: string
}) {
  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: dx * shift * t.value }, { translateY: dy * shift * t.value }, { rotate }],
  }))
  return (
    <Animated.View style={[{ position: 'absolute', top, left, width: corner, height: corner }, style]}>
      <Svg width={corner} height={corner}>
        <Path d={arm} stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </Svg>
    </Animated.View>
  )
}
