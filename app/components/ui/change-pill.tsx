import { TrendingDown, TrendingUp } from 'lucide-react-native'
import { Text, View } from 'react-native'
import { tabular, useTheme, withAlpha } from '@/constants/spotted-theme'
import { formatSignedPct } from './format'

export function ChangePill({ value, suffix, size = 'md' }: { value: number | null; suffix?: string; size?: 'md' | 'sm' }) {
  const { colors, radius, space, type } = useTheme()
  const text = formatSignedPct(value) + (suffix && value !== null ? ' ' + suffix : '')
  if (value === null || !Number.isFinite(value)) {
    return <Text maxFontSizeMultiplier={1.3} style={[type.caption, { color: colors.muted }]}>—</Text>
  }
  const color = value < 0 ? colors.loss : value > 0 ? colors.gain : colors.muted
  const Icon = value < 0 ? TrendingDown : TrendingUp
  return (
    <View
      accessibilityLabel={(value < 0 ? 'Down ' : 'Up ') + Math.abs(value).toFixed(2) + ' percent' + (suffix ? ' ' + suffix : '')}
      style={{
        flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: space.xs,
        paddingHorizontal: size === 'sm' ? 6 : space.s, paddingVertical: size === 'sm' ? 2 : 4,
        borderRadius: radius.pill, backgroundColor: withAlpha(color === colors.muted ? colors.faint : color, 0.14),
      }}
    >
      {value !== 0 ? <Icon size={12} color={color} strokeWidth={2.4} /> : null}
      <Text maxFontSizeMultiplier={1.3} style={[size === 'sm' ? type.caption : type.bodyStrong, tabular, { color }]}>{text}</Text>
    </View>
  )
}
