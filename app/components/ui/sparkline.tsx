import Svg, { Path } from 'react-native-svg'
import { useTheme } from '@/constants/spotted-theme'
import { pathFromPoints, resolveTone, type SparkTone } from './chart-math'

/** A small line chart. Renders nothing with fewer than 2 points. */
export function Sparkline({ points, width, height = 40, tone = 'auto' }: { points: number[]; width: number; height?: number; tone?: SparkTone }) {
  const { colors } = useTheme()
  if (points.length < 2) return null
  const geometry = pathFromPoints(points, width, height, 2)
  const resolved = resolveTone(points, tone)
  return (
    <Svg width={width} height={height} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Path d={geometry.line} stroke={colors[resolved]} strokeWidth={1.5} fill="none" strokeLinejoin="round" strokeLinecap="round" />
    </Svg>
  )
}
