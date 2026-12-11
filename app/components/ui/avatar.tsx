import { Text, View } from 'react-native'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'
import { useTheme } from '@/constants/spotted-theme'
import { avatarHues } from './avatar-hues'

/** A wallet avatar: a gradient from the address, or a monogram when there is none. */
export function Avatar({ address, label, size = 32, accessibilityLabel }: {
  address?: string | null
  label?: string
  size?: number
  accessibilityLabel?: string
}) {
  const { colors } = useTheme()
  if (!address) {
    const initials = (label ?? '').replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase()
    return (
      <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.elevated, borderWidth: 1, borderColor: colors.hairline, alignItems: 'center', justifyContent: 'center' }}>
        {initials ? <Text maxFontSizeMultiplier={1} style={{ fontFamily: 'SpaceGrotesk_700Bold', fontSize: Math.round(size * 0.38), color: colors.muted }}>{initials}</Text> : null}
      </View>
    )
  }
  const [a, b] = avatarHues(address)
  const id = 'avatar-' + address.slice(0, 8)
  return (
    <View accessible={!!accessibilityLabel} accessibilityRole="image" accessibilityLabel={accessibilityLabel}
      style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden' }}>
      <Svg width={size} height={size}>
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={`hsl(${a}, 80%, 58%)`} />
            <Stop offset="1" stopColor={`hsl(${b}, 75%, 42%)`} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={size} height={size} fill={`url(#${id})`} />
      </Svg>
    </View>
  )
}
