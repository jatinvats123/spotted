import { Linking, Pressable, Text } from 'react-native'
import { useTheme } from '@/constants/spotted-theme'

const sources = {
  market: { text: 'Data by CoinGecko API', url: 'https://www.coingecko.com/en/api' },
  onchain: { text: 'Onchain data by GeckoTerminal · CoinGecko API', url: 'https://www.geckoterminal.com' },
} as const

/** Required next to every CoinGecko or GeckoTerminal number. */
export function Attribution({ kind, align = 'left' }: { kind: 'market' | 'onchain'; align?: 'left' | 'center' | 'right' }) {
  const { colors, type } = useTheme()
  const source = sources[kind]
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={source.text}
      onPress={() => { void Linking.openURL(source.url).catch(() => undefined) }}
      style={{
        minHeight: 44, justifyContent: 'center',
        alignSelf: align === 'center' ? 'center' : align === 'right' ? 'flex-end' : 'flex-start',
      }}
    >
      <Text maxFontSizeMultiplier={1.3} style={[type.caption, { color: colors.muted, textDecorationLine: 'underline' }]}>{source.text}</Text>
    </Pressable>
  )
}
