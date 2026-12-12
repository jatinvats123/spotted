import * as Haptics from 'expo-haptics'
import * as Sharing from 'expo-sharing'
import { Share2 } from 'lucide-react-native'
import { type ComponentRef, type Ref, useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import Svg, { Defs, Path, RadialGradient, Rect, Stop } from 'react-native-svg'
import { captureRef } from 'react-native-view-shot'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { BodyStrong, Button, Caption, H1, IconButton, Label, TokenLogo, useToast } from '@/components/ui'
import { useSkrName } from '@/features/seeker/use-skr-name'
import { walletDisplayName } from '@/features/seeker/wallet-display'
import { shareStatusText, type ShareStatus } from './share-status'

type ShareSpotData = { company: string; symbol: string; image?: string | null; onSolana: boolean; status?: ShareStatus }
const width = 360
const height = 450
const accent = '#C6FF3D'
const text = '#F5F7FA'
const muted = '#8A93A0'

type CardView = ComponentRef<typeof View>

function ShareCard({ data, identity, target }: { data: ShareSpotData; identity: string | null; target: Ref<CardView> }) {
  const status = shareStatusText(data.status)
  return (
    <View ref={target} collapsable={false} pointerEvents="none" importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden style={styles.card}>
      <Svg style={StyleSheet.absoluteFill} width={width} height={height} viewBox="0 0 360 450">
        <Defs>
          <RadialGradient id="spot-glow" cx="6%" cy="3%" rx="75%" ry="65%">
            <Stop offset="0" stopColor={accent} stopOpacity={0.18} />
            <Stop offset="1" stopColor={accent} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width={width} height={height} fill="url(#spot-glow)" />
        <Path d="M 18 41 V 18 H 41 M 319 18 H 342 V 41 M 342 409 V 432 H 319 M 41 432 H 18 V 409"
          fill="none" stroke={accent} strokeWidth={2} />
      </Svg>
      <View style={styles.title}>
        <Label allowFontScaling={false} style={{ color: accent }}>I SPOTTED</Label>
        <H1 allowFontScaling={false} numberOfLines={3} style={styles.company}>{data.company}</H1>
      </View>
      <View style={styles.middle}>
        <View style={styles.token}>
          <TokenLogo uri={data.image} label={data.symbol} size={64} />
          <BodyStrong allowFontScaling={false} style={{ color: text, flexShrink: 1 }}>{data.symbol + (data.onSolana ? ' on Solana' : '')}</BodyStrong>
        </View>
        {status ? <BodyStrong allowFontScaling={false} style={{ color: text }}>{status}</BodyStrong> : null}
        {identity ? <Caption allowFontScaling={false} style={{ color: muted }}>{identity}</Caption> : null}
      </View>
      <View style={styles.footer}>
        <Caption allowFontScaling={false} style={{ color: text, fontSize: 11, flexShrink: 1 }}>Spotted · Point. Spot. Own.</Caption>
        <Caption allowFontScaling={false} style={{ color: muted, fontSize: 11 }}>Data by CoinGecko</Caption>
      </View>
    </View>
  )
}

export function ShareSpotControl({ data, icon = false }: { data: ShareSpotData; icon?: boolean }) {
  const { account } = useSeekerWallet()
  const name = useSkrName(account?.address)
  const identity = account ? walletDisplayName(account.address, name) : null
  const toast = useToast()
  const target = useRef<CardView>(null)
  const sharing = useRef(false)
  const [busy, setBusy] = useState(false)

  async function shareSpot() {
    const view = target.current
    if (sharing.current || !view) return
    sharing.current = true
    setBusy(true)
    try {
      if (!await Sharing.isAvailableAsync()) throw new Error('Sharing is unavailable on this device.')
      const uri = await captureRef(view, { format: 'png', width: width * 3, height: height * 3 })
      await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Share your spot' })
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined)
    } catch {
      toast.show('Could not share the spot. Try again.', 'error')
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => undefined)
    } finally {
      sharing.current = false
      setBusy(false)
    }
  }

  return (
    <>
      {icon
        ? <IconButton icon={Share2} label="Share" disabled={busy} onPress={() => void shareSpot()} />
        : <Button variant="secondary" title="Share" icon={Share2} loading={busy} onPress={() => void shareSpot()} />}
      <ShareCard data={data} target={target} identity={identity} />
    </>
  )
}

const styles = StyleSheet.create({
  card: {
    position: 'absolute', left: -800, top: 0, width, height,
    backgroundColor: '#0A0B0D', justifyContent: 'space-between', padding: 34,
  },
  title: { gap: 12 },
  company: { color: text, fontFamily: 'SpaceGrotesk_700Bold', fontSize: 44, lineHeight: 47 },
  middle: { gap: 12 },
  token: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  footer: { flexDirection: 'row', justifyContent: 'space-between', gap: 6 },
})
