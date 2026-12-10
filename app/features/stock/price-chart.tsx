import Svg, { Line, Polyline } from 'react-native-svg'
import { Body } from '@/components/spotted-ui'
import { useSpottedTheme } from '@/constants/spotted-theme'

export function PriceChart({ points }: { points: [number, number][] }) {
  const colors = useSpottedTheme()
  const sorted = points
    .filter(([time, price]) => Number.isFinite(time) && Number.isFinite(price) && price > 0)
    .sort(([a], [b]) => a - b)
  if (sorted.length < 2) return <Body muted>Chart unavailable</Body>

  const left = sorted[0][0]
  const right = sorted[sorted.length - 1][0]
  const [min, max] = sorted.reduce(
    ([min, max], [, price]) => [Math.min(min, price), Math.max(max, price)],
    [Infinity, -Infinity],
  )
  const line = sorted
    .map(([time, price]) => {
      const x = 4 + (right === left ? 0 : ((time - left) / (right - left)) * 292)
      const y = max === min ? 52 : 94 - ((price - min) / (max - min)) * 84
      return x.toFixed(1) + ',' + y.toFixed(1)
    })
    .join(' ')

  return (
    <Svg
      accessible
      accessibilityLabel="Seven-day tokenized market price chart"
      width="100%"
      height={108}
      viewBox="0 0 300 104"
      preserveAspectRatio="none"
    >
      <Line x1="4" x2="296" y1="100" y2="100" stroke={colors.edge} />
      <Polyline
        points={line}
        fill="none"
        stroke={colors.accent}
        strokeWidth={2.5}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </Svg>
  )
}
