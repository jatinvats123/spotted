import { useEffect, useRef, useState } from 'react'
import Animated, { Easing, interpolateColor, runOnJS, useAnimatedReaction, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { tabular, useTheme } from '@/constants/spotted-theme'
import { useReducedMotionPreference } from '@/features/accessibility/use-reduced-motion'
import { countedPrice } from './count-up'
import { formatUsd } from './format'

/** A tabular price that briefly flashes green or red when it changes. */
export function PriceText({
  value, size = 'title', currency = 'USD', flash = true, muted = false, format, countUp = false,
}: {
  value: number | null
  size?: 'display' | 'h1' | 'h2' | 'title' | 'body'
  currency?: string
  flash?: boolean
  muted?: boolean
  countUp?: boolean
  /** Custom formatter, e.g. `useMoney().format` for the user's currency. */
  format?: (value: number | null) => string
}) {
  const { colors, type } = useTheme()
  const base = muted ? colors.muted : colors.text
  const previous = useRef(value)
  const progress = useSharedValue(0)
  const target = useSharedValue(colors.gain)
  const reduced = useReducedMotionPreference(countUp)
  const [firstPrice] = useState(value)
  const started = useRef(false)
  const fraction = useSharedValue(countUp && !reduced ? 0 : 1)
  const [shownFraction, setShownFraction] = useState(countUp && !reduced ? 0 : 1)

  useEffect(() => {
    if (!countUp) return
    if (reduced || value !== firstPrice || firstPrice === null) {
      started.current = true
      fraction.value = 1
    } else if (!started.current) {
      started.current = true
      fraction.value = withTiming(1, { duration: 600, easing: Easing.out(Easing.cubic) })
    }
  }, [countUp, firstPrice, fraction, reduced, value])
  useAnimatedReaction(() => fraction.value, (next, previous) => {
    if (countUp && next !== previous) runOnJS(setShownFraction)(next)
  })

  useEffect(() => {
    const before = previous.current
    previous.current = value
    if (!flash || before === null || value === null || before === value) return
    target.value = value > before ? colors.gain : colors.loss
    progress.value = 1
    progress.value = withTiming(0, { duration: 400 })
  }, [value, flash, colors.gain, colors.loss, progress, target])

  const animated = useAnimatedStyle(() => ({ color: interpolateColor(progress.value, [0, 1], [base, target.value]) }))
  const shown = countUp && !reduced ? countedPrice(value, firstPrice, shownFraction) : value
  return (
    <Animated.Text maxFontSizeMultiplier={1.3} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.72}
      style={[type[size], tabular, { color: base, maxWidth: '100%' }, animated]}>
      {format ? format(shown) : formatUsd(shown, currency)}
    </Animated.Text>
  )
}
