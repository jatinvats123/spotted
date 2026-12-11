import { type ComponentRef, type ReactNode, useEffect, useRef, useState } from 'react'
import { Pressable, Text, TextInput, View } from 'react-native'
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated'
import { tabular, useTheme } from '@/constants/spotted-theme'
import { sanitizeAmount } from './amount-input'

/**
 * The big centred amount. A hidden decimal-pad input drives it; tapping the amount focuses it.
 * `readOnly` shows a value without the keyboard (e.g. a sell amount chosen by percentage).
 */
export function AmountDisplay({
  value, onChange, prefix = '$', suffix, hint, readOnly = false, accessibilityLabel = 'Amount in US dollars', decimals = 2,
}: {
  value: string
  onChange?: (value: string) => void
  prefix?: string
  suffix?: string
  hint?: ReactNode
  readOnly?: boolean
  accessibilityLabel?: string
  decimals?: number
}) {
  const { colors, space, type } = useTheme()
  const input = useRef<ComponentRef<typeof TextInput>>(null)
  const [focused, setFocused] = useState(false)
  const caret = useSharedValue(1)

  useEffect(() => {
    if (focused) caret.value = withRepeat(withSequence(withTiming(0, { duration: 450 }), withTiming(1, { duration: 450 })), -1)
    else {
      cancelAnimation(caret)
      caret.value = 0
    }
  }, [focused, caret])
  const caretStyle = useAnimatedStyle(() => ({ opacity: caret.value }))

  const big = { ...type.display, fontSize: 56, lineHeight: 64 }
  const shown = value || '0'
  return (
    <Pressable
      accessibilityRole={readOnly ? 'text' : 'button'}
      accessibilityLabel={`${accessibilityLabel}: ${prefix}${shown}${suffix ? ' ' + suffix : ''}`}
      accessibilityHint={readOnly ? undefined : 'Opens the number keypad'}
      disabled={readOnly}
      onPress={() => input.current?.focus()}
      style={{ alignItems: 'center', gap: space.xs, paddingVertical: space.l }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Text maxFontSizeMultiplier={1.1} style={[big, tabular, { color: value ? colors.text : colors.faint }]} numberOfLines={1} adjustsFontSizeToFit>
          {prefix}{shown}
        </Text>
        {!readOnly ? <Animated.View style={[{ width: 3, height: 48, marginLeft: 2, borderRadius: 2, backgroundColor: colors.accent }, caretStyle]} /> : null}
        {suffix ? <Text maxFontSizeMultiplier={1.1} style={[type.h2, { color: colors.muted, marginLeft: space.s }]}>{suffix}</Text> : null}
      </View>
      {hint}
      {!readOnly ? (
        <TextInput
          ref={input}
          value={value}
          onChangeText={(text) => onChange?.(sanitizeAmount(text, decimals))}
          keyboardType="decimal-pad"
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          accessibilityElementsHidden
          importantForAccessibility="no"
          caretHidden
          style={{ position: 'absolute', opacity: 0, width: 1, height: 1 }}
        />
      ) : null}
    </Pressable>
  )
}
