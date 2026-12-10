import { Image } from 'expo-image'
import { useState } from 'react'
import { Text, View } from 'react-native'
import { useTheme } from '@/constants/spotted-theme'

export function TokenLogo({ uri, label, size = 40 }: { uri?: string | null; label: string; size?: number }) {
  const { colors } = useTheme()
  const [failed, setFailed] = useState(false)
  const initials = label.replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase() || '?'
  const circle = { width: size, height: size, borderRadius: size / 2 }
  if (uri && !failed) {
    return (
      <Image
        accessibilityIgnoresInvertColors
        source={{ uri }}
        transition={150}
        onError={() => setFailed(true)}
        style={[circle, { backgroundColor: colors.elevated }]}
      />
    )
  }
  return (
    <View accessible={false} style={[circle, { backgroundColor: colors.elevated, alignItems: 'center', justifyContent: 'center' }]}>
      <Text maxFontSizeMultiplier={1} style={{ fontFamily: 'SpaceGrotesk_700Bold', fontSize: Math.round(size * 0.38), color: colors.accent }}>
        {initials}
      </Text>
    </View>
  )
}
