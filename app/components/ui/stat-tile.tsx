import type { PropsWithChildren } from 'react'
import { View } from 'react-native'
import { useTheme } from '@/constants/spotted-theme'
import { Caption, Title, type Tone } from './text'

export function StatTile({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: Tone }) {
  const { colors, radius, space } = useTheme()
  return (
    <View style={{ flexBasis: '46%', flexGrow: 1, gap: 2, padding: space.m, borderRadius: radius.m, backgroundColor: colors.elevated }}>
      <Caption muted numberOfLines={1}>{label}</Caption>
      <Title tabular tone={tone} numberOfLines={1}>{value}</Title>
      {hint ? <Caption muted numberOfLines={1}>{hint}</Caption> : null}
    </View>
  )
}

export function StatGrid({ children }: PropsWithChildren) {
  const { space } = useTheme()
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{children}</View>
}
