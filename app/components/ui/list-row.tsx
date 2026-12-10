import { ChevronRight } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { tabular, useTheme } from '@/constants/spotted-theme'
import { PressableScale } from './pressable-scale'
import { Caption, Title } from './text'

export function ListRow({
  left, title, subtitle, right, rightSub, onPress, chevron = false, accessibilityLabel,
}: {
  left?: ReactNode
  title: string
  subtitle?: string
  right?: ReactNode
  rightSub?: ReactNode
  onPress?: () => void
  chevron?: boolean
  accessibilityLabel?: string
}) {
  const { colors, space } = useTheme()
  const content = (
    <>
      {left}
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Title numberOfLines={1}>{title}</Title>
        {subtitle ? <Caption muted numberOfLines={1}>{subtitle}</Caption> : null}
      </View>
      {right !== undefined || rightSub !== undefined ? (
        <View style={{ alignItems: 'flex-end', gap: 2, flexShrink: 0 }}>
          {typeof right === 'string' ? <Title tabular style={tabular}>{right}</Title> : right}
          {typeof rightSub === 'string' ? <Caption muted tabular>{rightSub}</Caption> : rightSub}
        </View>
      ) : null}
      {chevron ? <ChevronRight size={20} color={colors.faint} /> : null}
    </>
  )
  const style = { minHeight: 64, flexDirection: 'row' as const, alignItems: 'center' as const, gap: space.m }
  if (!onPress) return <View style={style}>{content}</View>
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? title} onPress={onPress} style={style}>
      {content}
    </PressableScale>
  )
}
