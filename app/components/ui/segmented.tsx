import * as Haptics from 'expo-haptics'
import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import Animated, { useAnimatedStyle, withTiming } from 'react-native-reanimated'
import { useTheme } from '@/constants/spotted-theme'
import { Caption } from './text'

export type SegmentedOption<T> = { value: T; label: string; hint?: string }

export function Segmented<T extends string | number>({
  options, value, onChange, size = 'md', label, disabled = false,
}: {
  options: readonly SegmentedOption<T>[]
  value: T
  onChange: (value: T) => void
  size?: 'md' | 'sm'
  label: string
  disabled?: boolean
}) {
  const { colors, radius, type } = useTheme()
  const [width, setWidth] = useState(0)
  const index = options.findIndex((option) => option.value === value)
  const segment = options.length ? width / options.length : 0
  const height = size === 'sm' ? 36 : options.some((o) => o.hint) ? 52 : 44
  const thumb = useAnimatedStyle(() => ({
    opacity: withTiming(index < 0 ? 0 : 1, { duration: 120 }),
    transform: [{ translateX: withTiming(Math.max(0, index) * segment, { duration: 200 }) }],
  }))

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width - 6)}
      style={{ flexDirection: 'row', backgroundColor: colors.elevated, borderRadius: radius.m, padding: 3, opacity: disabled ? 0.5 : 1 }}
    >
      {segment > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[{ position: 'absolute', top: 3, left: 3, width: segment, height, borderRadius: radius.s + 2, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.hairline }, thumb]}
        />
      ) : null}
      {options.map((option) => {
        const selected = option.value === value
        return (
          <Pressable
            key={String(option.value)}
            accessibilityRole="radio"
            accessibilityLabel={option.label + (option.hint ? ', ' + option.hint : '')}
            accessibilityState={{ selected, disabled }}
            disabled={disabled}
            onPress={() => {
              if (selected) return
              void Haptics.selectionAsync().catch(() => undefined)
              onChange(option.value)
            }}
            style={{ flex: 1, height, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}
          >
            <Text maxFontSizeMultiplier={1.3} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78}
              style={[type.bodyStrong, { maxWidth: '100%', fontSize: size === 'sm' ? 13 : 14, color: selected ? colors.text : colors.muted }]}>
              {option.label}
            </Text>
            {option.hint ? <Caption muted numberOfLines={1} tabular>{option.hint}</Caption> : null}
          </Pressable>
        )
      })}
    </View>
  )
}
