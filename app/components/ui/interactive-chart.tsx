import * as Haptics from 'expo-haptics'
import { ChartNoAxesColumn } from 'lucide-react-native'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { View } from 'react-native'
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler'
import Animated, { Easing, useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated'
import Svg, { Circle, ClipPath, Defs, G, Line, LinearGradient, Path, Rect, Stop } from 'react-native-svg'
import { tabular, useTheme, withAlpha } from '@/constants/spotted-theme'
import { indexFromX, pathFromPoints, resolveTone, scrubLabel, xForTime } from './chart-math'
import { EmptyState } from './empty-state'
import { formatUsd } from './format'
import { Caption } from './text'

const AnimatedRect = Animated.createAnimatedComponent(Rect)
const PAD = 12
const HAPTIC_GAP_MS = 40

export type ChartPoint = { t: number; c: number }

/**
 * Line + gradient area chart. Long-press then drag to scrub: a hairline, a dot and a time label
 * follow the finger, with a selection haptic per point (throttled to one per 40 ms).
 */
export function InteractiveChart({
  candles, height = 220, onScrub, shading = [], formatValue = formatUsd,
}: {
  candles: ChartPoint[]
  height?: number
  onScrub?: (point: ChartPoint | null) => void
  shading?: { from: number; to: number }[]
  formatValue?: (value: number) => string
}) {
  const { colors, space } = useTheme()
  const [width, setWidth] = useState(0)
  const [index, setIndex] = useState<number | null>(null)
  const lastHaptic = useRef(0)
  const lastIndex = useRef<number | null>(null)
  const reveal = useSharedValue(0)

  const values = useMemo(() => candles.map((c) => c.c), [candles])
  const times = useMemo(() => candles.map((c) => c.t), [candles])
  const geometry = useMemo(() => pathFromPoints(values, width, height, PAD), [values, width, height])
  const tone = colors[resolveTone(values, 'auto') === 'loss' ? 'loss' : 'gain']
  const dataKey = candles.length ? `${candles.length}:${candles[0].t}:${candles[candles.length - 1].t}` : 'empty'

  useEffect(() => {
    if (!width) return
    reveal.value = 0
    reveal.value = withTiming(width, { duration: 450, easing: Easing.out(Easing.cubic) })
  }, [dataKey, width, reveal])
  const clipProps = useAnimatedProps(() => ({ width: reveal.value }))

  const update = useCallback((x: number) => {
    const next = indexFromX(x, width, candles.length)
    if (next === lastIndex.current) return
    lastIndex.current = next
    setIndex(next)
    onScrub?.(candles[next])
    const now = Date.now()
    if (now - lastHaptic.current >= HAPTIC_GAP_MS) {
      lastHaptic.current = now
      void Haptics.selectionAsync().catch(() => undefined)
    }
  }, [width, candles, onScrub])

  const clear = useCallback(() => {
    lastIndex.current = null
    setIndex(null)
    onScrub?.(null)
  }, [onScrub])

  const pan = usePanGesture({
    activateAfterLongPress: 120,
    runOnJS: true,
    onActivate: (event) => update(event.x),
    onUpdate: (event) => update(event.x),
    onFinalize: () => clear(),
  })

  if (candles.length < 2) {
    return (
      <View style={{ height, justifyContent: 'center' }}>
        <EmptyState icon={ChartNoAxesColumn} title="No chart data yet" body="GeckoTerminal has no trades for this range." />
      </View>
    )
  }

  const scrubX = index !== null ? geometry.xs[index] : null
  const scrubY = index !== null ? geometry.ys[index] : null
  const labelWidth = 112
  const labelLeft = scrubX === null ? 0 : Math.max(0, Math.min(width - labelWidth, scrubX - labelWidth / 2))

  return (
    <View
      accessible
      accessibilityLabel={`Price chart, ${formatValue(values[0])} to ${formatValue(values[values.length - 1])}. Long press and drag to see prices.`}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={{ height }}
    >
      {width > 0 ? (
        <GestureDetector gesture={pan}>
          <View style={{ height }}>
            <Svg width={width} height={height}>
              <Defs>
                <LinearGradient id="chart-fill" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor={tone} stopOpacity={0.24} />
                  <Stop offset="1" stopColor={tone} stopOpacity={0} />
                </LinearGradient>
                <ClipPath id="chart-reveal">
                  <AnimatedRect x={0} y={0} height={height} animatedProps={clipProps} />
                </ClipPath>
              </Defs>
              {shading.map((span) => {
                const x1 = xForTime(span.from, times, width)
                const x2 = xForTime(span.to, times, width)
                return x2 - x1 > 0.5 ? <Rect key={span.from} x={x1} y={0} width={x2 - x1} height={height} fill={colors.elevated} /> : null
              })}
              <G clipPath="url(#chart-reveal)">
                <Path d={geometry.area} fill="url(#chart-fill)" />
                <Path d={geometry.line} stroke={tone} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
              </G>
              {scrubX !== null && scrubY !== null ? (
                <>
                  <Line x1={scrubX} x2={scrubX} y1={0} y2={height} stroke={colors.hairline} strokeWidth={1} />
                  <Circle cx={scrubX} cy={scrubY} r={5} fill={tone} stroke={colors.surface} strokeWidth={2} />
                </>
              ) : null}
            </Svg>
            <View pointerEvents="none" style={{ position: 'absolute', right: 0, top: 0, bottom: 0, justifyContent: 'space-between', paddingVertical: 0 }}>
              <Caption muted tabular style={{ ...tabular, backgroundColor: withAlpha(colors.background, 0.6) }}>{formatValue(geometry.max)}</Caption>
              <Caption muted tabular style={{ ...tabular, backgroundColor: withAlpha(colors.background, 0.6) }}>{formatValue(geometry.min)}</Caption>
            </View>
            {index !== null ? (
              <View
                pointerEvents="none"
                style={{
                  position: 'absolute', top: -space.xs, left: labelLeft, width: labelWidth, alignItems: 'center',
                  paddingVertical: 2, borderRadius: 6, backgroundColor: colors.elevated,
                }}
              >
                <Caption tabular>{scrubLabel(candles[index].t)}</Caption>
              </View>
            ) : null}
          </View>
        </GestureDetector>
      ) : null}
    </View>
  )
}
