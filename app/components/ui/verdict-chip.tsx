import { Scale } from 'lucide-react-native'
import { Text, View } from 'react-native'
import { tabular, useTheme, withAlpha } from '@/constants/spotted-theme'
import type { Verdict } from '@/services/market-api'
import { formatSignedPct } from './format'
import { verdictMeta } from './verdict'

/** Fair price check result: label plus the signed gap to the reference. */
export function VerdictChip({ verdict, premiumPct, compact = false }: { verdict: Verdict | null | undefined; premiumPct: number | null | undefined; compact?: boolean }) {
  const { colors, radius, space, type } = useTheme()
  const meta = verdictMeta(verdict)
  const color = colors[meta.tone]
  const hasGap = verdict && premiumPct !== null && premiumPct !== undefined
  const text = compact && hasGap ? formatSignedPct(premiumPct) : hasGap ? `${meta.label} · ${formatSignedPct(premiumPct)}` : meta.label
  return (
    <View
      accessibilityLabel={hasGap ? `${meta.label}, ${formatSignedPct(premiumPct)} versus the reference price` : meta.label}
      style={{
        flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: space.xs,
        paddingHorizontal: compact ? 6 : space.s, paddingVertical: compact ? 2 : 4, borderRadius: radius.pill,
        backgroundColor: withAlpha(meta.tone === 'muted' ? colors.faint : color, 0.14),
      }}
    >
      {!compact ? <Scale size={12} color={color} strokeWidth={2.4} /> : null}
      <Text maxFontSizeMultiplier={1.3} numberOfLines={1} style={[type.caption, tabular, { color }]}>{text}</Text>
    </View>
  )
}
