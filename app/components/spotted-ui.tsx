import Clipboard from '@react-native-clipboard/clipboard'
import { PropsWithChildren, useState } from 'react'
import { Linking, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { radius, space, type, useSpottedTheme } from '@/constants/spotted-theme'

export function Page({ children, refresh }: PropsWithChildren<{ refresh?: { active: boolean; run: () => void } }>) {
  const colors = useSpottedTheme()
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: space.large, gap: space.medium }}
        refreshControl={refresh && <RefreshControl refreshing={refresh.active} onRefresh={refresh.run} tintColor={colors.accent} />}>
        {children}
      </ScrollView>
    </SafeAreaView>
  )
}

export function Title({ children }: PropsWithChildren) {
  const colors = useSpottedTheme()
  return <Text accessibilityRole="header" style={{ color: colors.text, fontSize: type.heading, fontWeight: '800' }}>{children}</Text>
}

export function Body({ children, muted = false, strong = false }: PropsWithChildren<{ muted?: boolean; strong?: boolean }>) {
  const colors = useSpottedTheme()
  return <Text style={{ color: muted ? colors.muted : colors.text, fontSize: strong ? type.title : type.body, fontWeight: strong ? '700' : '400' }}>{children}</Text>
}

export function Card({ children }: PropsWithChildren) {
  const colors = useSpottedTheme()
  return <View style={{ padding: space.medium, gap: space.small, borderRadius: radius.panel, borderColor: colors.edge, borderWidth: 1, backgroundColor: colors.card }}>{children}</View>
}

export function Button({ title, onPress, secondary, disabled }: { title: string; onPress: () => void; secondary?: boolean; disabled?: boolean }) {
  const colors = useSpottedTheme()
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!disabled }} disabled={disabled} onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 48, justifyContent: 'center', alignItems: 'center', paddingHorizontal: space.medium,
        borderRadius: radius.small, opacity: disabled ? 0.5 : pressed ? 0.75 : 1, borderWidth: 1,
        borderColor: secondary ? colors.edge : colors.accent, backgroundColor: secondary ? colors.card : colors.accent,
      })}>
      <Text style={{ color: secondary ? colors.text : colors.accentText, fontSize: type.body, fontWeight: '700' }}>{title}</Text>
    </Pressable>
  )
}

export function Badge({ children }: PropsWithChildren) {
  const colors = useSpottedTheme()
  return <Text style={{ color: colors.accent, backgroundColor: colors.background, alignSelf: 'flex-start', borderRadius: radius.small, padding: space.small, fontSize: type.caption, fontWeight: '700' }}>{children}</Text>
}

export function PriceChange({ value }: { value: number | null }) {
  const colors = useSpottedTheme()
  if (value == null) return <Body muted>24h change unavailable</Body>
  const color = value < 0 ? colors.loss : value > 0 ? colors.accent : colors.muted
  const arrow = value < 0 ? '↓ ' : value > 0 ? '↑ ' : ''
  return <Text style={{ color, fontWeight: '700' }}>{arrow}{Math.abs(value).toFixed(2)}% over 24h</Text>
}

export function AddressPill({ address, label = 'Copy address' }: { address: string; label?: string }) {
  const [copied, setCopied] = useState(false)
  return <Button secondary title={copied ? 'Copied' : label + ' · ' + address.slice(0, 5) + '…' + address.slice(-5)}
    onPress={() => { Clipboard.setString(address); setCopied(true) }} />
}

export function Skeleton() {
  const colors = useSpottedTheme()
  return <View accessibilityLabel="Loading market data" style={{ gap: space.small }}>
    {[1, 2, 3].map((row) => <View key={row} style={{ height: 76, backgroundColor: colors.card, borderColor: colors.edge, borderWidth: 1, borderRadius: radius.panel }} />)}
  </View>
}

export function Source({ onchain = false }: { onchain?: boolean }) {
  // TODO: Add the unmodified CoinGecko and GeckoTerminal marks from the official brand kit.
  const colors = useSpottedTheme()
  const name = onchain ? 'On-chain data by GeckoTerminal' : 'Data provided by CoinGecko'
  const url = onchain ? 'https://www.geckoterminal.com' : 'https://www.coingecko.com'
  return <Pressable accessibilityRole="link" onPress={() => { void Linking.openURL(url).catch(() => undefined) }}
    style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
    <Text style={{ color: colors.muted, fontSize: type.caption, textDecorationLine: 'underline' }}>{name}</Text>
  </Pressable>
}
