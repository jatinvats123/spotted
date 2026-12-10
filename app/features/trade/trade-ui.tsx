import { PropsWithChildren } from 'react'
import { Pressable, Text, View } from 'react-native'
import { radius, space, type, useSpottedTheme } from '@/constants/spotted-theme'

export function Chips<T extends string | number>({ options, value, onChange, label, disabled }: {
  options: readonly { value: T; label: string; hint?: string }[]
  value: T
  onChange: (value: T) => void
  label: string
  disabled?: boolean
}) {
  const colors = useSpottedTheme()
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.small }}>
      {options.map((option) => {
        const selected = option.value === value
        return (
          <Pressable key={String(option.value)} accessibilityRole="radio" accessibilityState={{ selected, disabled: !!disabled }}
            disabled={disabled} onPress={() => onChange(option.value)}
            style={({ pressed }) => ({
              minHeight: 44, minWidth: 64, paddingHorizontal: space.medium, paddingVertical: 6, justifyContent: 'center', alignItems: 'center',
              borderRadius: radius.small, borderWidth: 1, borderColor: selected ? colors.accent : colors.edge,
              backgroundColor: selected ? colors.accent : colors.card, opacity: disabled ? 0.5 : pressed ? 0.75 : 1,
            })}>
            <Text style={{ color: selected ? colors.accentText : colors.text, fontWeight: '700', fontSize: type.body }}>{option.label}</Text>
            {option.hint ? <Text style={{ color: selected ? colors.accentText : colors.muted, fontSize: type.caption }}>{option.hint}</Text> : null}
          </Pressable>
        )
      })}
    </View>
  )
}

export function Row({ label, value, emphasis }: { label: string; value: string; emphasis?: boolean }) {
  const colors = useSpottedTheme()
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.medium }}>
      <Text style={{ color: colors.muted, fontSize: type.body, flexShrink: 1 }}>{label}</Text>
      <Text style={{ color: colors.text, fontSize: emphasis ? type.title : type.body, fontWeight: emphasis ? '800' : '600', textAlign: 'right', flexShrink: 1 }}>{value}</Text>
    </View>
  )
}

export function Notice({ tone, children }: PropsWithChildren<{ tone: 'info' | 'warn' | 'error' }>) {
  const colors = useSpottedTheme()
  const color = tone === 'error' ? colors.loss : tone === 'warn' ? '#E8B860' : colors.muted
  return (
    <View accessibilityRole={tone === 'info' ? undefined : 'alert'} style={{ borderLeftWidth: 3, borderLeftColor: color, paddingLeft: space.small }}>
      <Text style={{ color: tone === 'info' ? colors.muted : colors.text, fontSize: type.body }}>{children}</Text>
    </View>
  )
}

export function Label({ children }: PropsWithChildren) {
  const colors = useSpottedTheme()
  return <Text style={{ color: colors.muted, fontSize: type.caption, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6 }}>{children}</Text>
}
