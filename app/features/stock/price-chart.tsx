import { useState } from 'react'
import { View } from 'react-native'
import Svg, { Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg'
import { Caption, ChangePill, formatUsd } from '@/components/ui'
import { useTheme } from '@/constants/spotted-theme'

const HEIGHT = 140
const PAD_Y = 8

export function PriceChart({ points }: { points: [number, number][] }) {
  const { colors, space } = useTheme()
  const [width, setWidth] = useState(0)
  const sorted = points
    .filter(([time, price]) => Number.isFinite(time) && Number.isFinite(price) && price > 0)
    .sort(([a], [b]) => a - b)
  if (sorted.length < 2) return <Caption muted>Chart unavailable</Caption>

  const left = sorted[0][0]
  const right = sorted[sorted.length - 1][0]
  const [min, max] = sorted.reduce(([lo, hi], [, price]) => [Math.min(lo, price), Math.max(hi, price)], [Infinity, -Infinity])
  const first = sorted[0][1]
  const last = sorted[sorted.length - 1][1]
  const change = ((last - first) / first) * 100
  const stroke = change < 0 ? colors.loss : colors.gain

  const coords = sorted.map(([time, price]) => {
    const x = right === left ? 0 : ((time - left) / (right - left)) * width
    const y = max === min ? HEIGHT / 2 : PAD_Y + (1 - (price - min) / (max - min)) * (HEIGHT - PAD_Y * 2)
    return [x, y] as const
  })
  const line = coords.map(([x, y], index) => (index ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1)).join(' ')
  const area = line + ` L${width.toFixed(1)} ${HEIGHT} L0 ${HEIGHT} Z`

  return (
    <View style={{ gap: space.s }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Caption muted tabular>High {formatUsd(max)} · Low {formatUsd(min)}</Caption>
        <ChangePill value={change} size="sm" />
      </View>
      <View
        accessible
        accessibilityLabel={`Seven-day tokenized market price chart, from ${formatUsd(first)} to ${formatUsd(last)}`}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        style={{ height: HEIGHT }}
      >
        {width > 0 ? (
          <Svg width={width} height={HEIGHT}>
            <Defs>
              <LinearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={stroke} stopOpacity={0.28} />
                <Stop offset="1" stopColor={stroke} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Line x1="0" x2={width} y1={HEIGHT - 0.5} y2={HEIGHT - 0.5} stroke={colors.hairline} />
            <Path d={area} fill="url(#fill)" />
            <Path d={line} fill="none" stroke={stroke} strokeWidth={2.25} strokeLinejoin="round" strokeLinecap="round" />
          </Svg>
        ) : null}
      </View>
    </View>
  )
}
