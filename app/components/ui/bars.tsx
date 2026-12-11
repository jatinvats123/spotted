import { View } from 'react-native'
import { useTheme, withAlpha } from '@/constants/spotted-theme'
import { Caption } from './text'

const pct = (n: number) => Math.round(n) + '%'

/** A 6 px bar filled with accent up to value/max. */
export function LiquidityBar({ value, max }: { value: number | null; max: number | null }) {
  const { colors, radius } = useTheme()
  const share = value && max && max > 0 ? Math.max(0.02, Math.min(1, value / max)) : 0
  return (
    <View accessible={false} style={{ height: 6, borderRadius: radius.pill, backgroundColor: colors.elevated, overflow: 'hidden' }}>
      <View style={{ width: `${share * 100}%`, height: 6, borderRadius: radius.pill, backgroundColor: colors.accent }} />
    </View>
  )
}

/** Buy vs sell split: gain on the left, loss on the right. */
export function PressureBar({ buys, sells }: { buys: number; sells: number }) {
  const { colors, radius, space } = useTheme()
  const total = buys + sells
  const buyShare = total > 0 ? buys / total : 0.5
  return (
    <View accessible accessibilityLabel={total > 0 ? `${pct(buyShare * 100)} buys, ${pct((1 - buyShare) * 100)} sells` : 'No trades'} style={{ gap: space.xs }}>
      <View style={{ flexDirection: 'row', height: 8, borderRadius: radius.pill, overflow: 'hidden', gap: 2, backgroundColor: colors.elevated }}>
        {total > 0 ? (
          <>
            <View style={{ flex: buyShare, backgroundColor: colors.gain }} />
            <View style={{ flex: 1 - buyShare, backgroundColor: colors.loss }} />
          </>
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Caption tone="gain" tabular>{total > 0 ? `Buys ${pct(buyShare * 100)}` : 'Buys —'}</Caption>
        <Caption tone="loss" tabular>{total > 0 ? `Sells ${pct((1 - buyShare) * 100)}` : 'Sells —'}</Caption>
      </View>
    </View>
  )
}

/** Stacked holder-share bar: top 10, 11–20, 21–40 and the rest. */
export function DistributionBar({ top10, from11to20, from21to40, rest }: { top10: number | null; from11to20: number | null; from21to40: number | null; rest: number | null }) {
  const { colors, radius, space } = useTheme()
  const segments = [
    { label: 'Top 10', value: top10, color: colors.accent },
    { label: '11–20', value: from11to20, color: withAlpha(colors.accent, 0.6) },
    { label: '21–40', value: from21to40, color: withAlpha(colors.accent, 0.3) },
    { label: 'Rest', value: rest, color: colors.elevated },
  ]
  const known = segments.filter((s) => typeof s.value === 'number' && s.value > 0)
  return (
    <View style={{ gap: space.s }}>
      <View
        accessible
        accessibilityLabel={known.map((s) => `${s.label} ${(s.value as number).toFixed(1)} percent`).join(', ')}
        style={{ flexDirection: 'row', height: 10, borderRadius: radius.pill, overflow: 'hidden', backgroundColor: colors.elevated, borderWidth: 1, borderColor: colors.hairline }}
      >
        {known.map((s) => <View key={s.label} style={{ flex: s.value as number, backgroundColor: s.color }} />)}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.m }}>
        {segments.map((s) => (
          <View key={s.label} style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
            <View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: s.color, borderWidth: s.color === colors.elevated ? 1 : 0, borderColor: colors.hairline }} />
            <Caption muted tabular>{s.label} {typeof s.value === 'number' ? s.value.toFixed(1) + '%' : '—'}</Caption>
          </View>
        ))}
      </View>
    </View>
  )
}
