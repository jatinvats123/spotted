import type { LucideIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { useTheme } from '@/constants/spotted-theme'
import { Body, H2 } from './text'

export function EmptyState({ icon: Icon, title, body, action }: { icon: LucideIcon; title: string; body: string; action?: ReactNode }) {
  const { colors, space } = useTheme()
  return (
    <View style={{ alignItems: 'center', gap: space.m, paddingVertical: space.xxxl, paddingHorizontal: space.l }}>
      <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: colors.elevated, alignItems: 'center', justifyContent: 'center' }}>
        <Icon size={28} color={colors.accent} strokeWidth={2} />
      </View>
      <H2 center>{title}</H2>
      <Body muted center>{body}</Body>
      {action ? <View style={{ alignSelf: 'stretch', gap: space.s, marginTop: space.s }}>{action}</View> : null}
    </View>
  )
}
