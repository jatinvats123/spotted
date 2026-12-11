import { useQuery } from '@tanstack/react-query'
import { useRouter } from 'expo-router'
import { CircleCheck, CircleX, Clock, ExternalLink, LayoutGrid } from 'lucide-react-native'
import { useEffect } from 'react'
import { Linking, View } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated'
import * as Haptics from 'expo-haptics'
import { Attribution, BodyStrong, Body, Button, Card, CopyField, H1, Screen } from '@/components/ui'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { useTheme } from '@/constants/spotted-theme'
import type { SpotStatus } from '@/features/collection/types'
import { useStock } from '@/features/data/queries'
import { ShareSpotControl } from '@/features/share/share-card'
import { formatTokenAmount } from './amounts'
import { fetchNetworkFeeSol } from './network-fee'

export type TradeReceipt = {
  kind: 'buy' | 'sell' | 'paper'
  symbol: string
  signature: string
  explorerUrl: string
  /** What left the wallet ("12.5 USDC"); null for paper spots. */
  paid: string | null
  /** What arrived ("0.0364 TSLAX"). */
  received: string | null
  /** USD per stock token at execution. */
  priceUsd: number | null
  /** Headline amount: tokens bought, or the receive token's amount for a sell. */
  amount: number | null
  receiveSymbol: string
  company: string
  rwaId?: string
  status?: SpotStatus | 'confirming'
}

const statusLabel = {
  confirming: 'Confirming…',
  confirmed: 'Confirmed',
  pending: 'Still confirming — check Explorer',
  failed: 'Transaction failed on-chain',
}

function Row({ label, value }: { label: string; value: string }) {
  const { space } = useTheme()
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.l, minHeight: 28, alignItems: 'baseline' }}>
      <Body muted>{label}</Body>
      <BodyStrong tabular style={{ flexShrink: 1, textAlign: 'right' }}>{value}</BodyStrong>
    </View>
  )
}

export function ReceiptScreen({ receipt, onDone, formatUsd }: { receipt: TradeReceipt; onDone: () => void; formatUsd: (usd: number | null) => string }) {
  const router = useRouter()
  const { colors, space } = useTheme()
  const wallet = useSeekerWallet()
  const stock = useStock(receipt.rwaId)
  const scale = useSharedValue(0.4)
  const iconStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }], opacity: Math.min(1, scale.get()) }))

  useEffect(() => {
    scale.set(withSpring(1, { damping: 12, stiffness: 180 }))
  }, [scale])

  useEffect(() => {
    if (receipt.status === 'confirming' || receipt.status === 'pending') return
    const type = receipt.status === 'failed' ? Haptics.NotificationFeedbackType.Error : Haptics.NotificationFeedbackType.Success
    void Haptics.notificationAsync(type).catch(() => undefined)
  }, [receipt.status])

  const fee = useQuery({
    queryKey: ['network-fee', receipt.signature],
    queryFn: () => fetchNetworkFeeSol(wallet.client, receipt.signature),
    refetchInterval: (query) => query.state.data == null && query.state.dataUpdateCount < 5 ? 2000 : false,
    retry: 2,
    staleTime: Infinity,
  })

  const confirmed = receipt.status === undefined || receipt.status === 'confirmed'
  const StatusIcon = confirmed ? CircleCheck : receipt.status === 'failed' ? CircleX : Clock
  const title = !confirmed
    ? (receipt.kind === 'paper' ? 'Paper spot submitted' : 'Order submitted')
    : receipt.kind === 'buy'
    ? `You own ${receipt.amount === null ? '' : formatTokenAmount(receipt.amount) + ' '}${receipt.symbol}`
    : receipt.kind === 'sell'
      ? `Sold for ${receipt.amount === null ? '' : formatTokenAmount(receipt.amount) + ' '}${receipt.receiveSymbol}`
      : 'Spotted on devnet'
  const segment = receipt.kind === 'paper' ? 'spotted' : 'owned'

  return (
    <Screen
      footer={
        <>
          <Button title="See it in Portfolio" icon={LayoutGrid} onPress={() => router.replace({ pathname: '/portfolio', params: { segment } })} />
          <Button variant="ghost" size="md" title="Done" onPress={onDone} />
        </>
      }
    >
      <View style={{ alignItems: 'center', gap: space.m, paddingTop: space.xxl }}>
        <Animated.View style={iconStyle}>
          <StatusIcon size={72} color={receipt.status === 'failed' ? colors.loss : colors.accent} strokeWidth={1.8} />
        </Animated.View>
        <H1 center>{title}</H1>
        {receipt.status ? <View accessibilityLiveRegion="polite"><BodyStrong>{statusLabel[receipt.status]}</BodyStrong></View> : null}
        {receipt.kind === 'paper' && confirmed ? <Body muted center>Your paper spot is recorded on Solana devnet. No real money moved.</Body> : null}
      </View>
      <Card>
        <Row label="Paid" value={receipt.paid ?? '—'} />
        <Row label="Received" value={receipt.received ?? '—'} />
        <Row label={receipt.kind === 'paper' ? 'Price spotted' : 'Price per token'} value={formatUsd(receipt.priceUsd)} />
        <Row label="Network fee" value={fee.data === null || fee.data === undefined ? '—' : `${formatTokenAmount(fee.data)} SOL`} />
        <CopyField label="Signature" value={receipt.signature} />
        <Attribution kind="onchain" />
      </Card>
      <Button
        variant="secondary"
        icon={ExternalLink}
        title={receipt.kind === 'paper' ? 'View on Solana Explorer' : 'View on Solscan'}
        onPress={() => { void Linking.openURL(receipt.explorerUrl).catch(() => undefined) }}
      />
      <ShareSpotControl data={{
        company: stock.data?.company ?? receipt.company, symbol: receipt.symbol, onSolana: true,
        image: stock.data?.versions.find((version) => version.symbol === receipt.symbol)?.image,
      }} />
    </Screen>
  )
}
