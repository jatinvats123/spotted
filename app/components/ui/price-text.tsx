import { useEffect, useRef } from 'react'
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { tabular, useTheme } from '@/constants/spotted-theme'
import { formatUsd } from './format'

/** A tabular price that briefly flashes green or red when it changes. */
export function PriceText({
  value, size = 'title', currency = 'USD', flash = true, muted = false, format,
}: {
  value: number | null
  size?: 'display' | 'h1' | 'h2' | 'title' | 'body'
  currency?: string
  flash?: boolean
  muted?: boolean
  /** Custom formatter, e.g. `useMoney().format` for the user's currency. */
  format?: (value: number | null) => string
}) {
  const { colors, type } = useTheme()
  const base = muted ? colors.muted : colors.text
  const previous = useRef(value)
  const progress = useSharedValue(0)
  const target = useSharedValue(colors.gain)

  useEffect(() => {
    const before = previous.current
    previous.current = value
    if (!flash || before === null || value === null || before === value) return
    target.value = value > before ? colors.gain : colors.loss
    progress.value = 1
    progress.value = withTiming(0, { duration: 400 })
  }, [value, flash, colors.gain, colors.loss, progress, target])

  const animated = useAnimatedStyle(() => ({ color: interpolateColor(progress.value, [0, 1], [base, target.value]) }))
  return (
    <Animated.Text maxFontSizeMultiplier={1.3} numberOfLines={1} style={[type[size], tabular, { color: base }, animated]}>
      {format ? format(value) : formatUsd(value, currency)}
    </Animated.Text>
  )
}
