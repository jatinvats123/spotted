import { useQuery } from '@tanstack/react-query'
import * as Haptics from 'expo-haptics'
import { Href, useRouter } from 'expo-router'
import { BadgeCheck, EllipsisVertical, ExternalLink, ScanLine, Search, SquareArrowOutUpRight, Trash2 } from 'lucide-react-native'
import { useEffect, useMemo, useState } from 'react'
import { Alert, Linking, View } from 'react-native'
import {
  Attribution, Badge, Body, Button, Caption, Card, ChangePill, Display, EmptyState, IconButton, Label, ListRow, Notice,
  Segmented, Sheet, StatGrid, StatTile, TokenLogo, useToast,
} from '@/components/ui'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { useTheme } from '@/constants/spotted-theme'
import { ALERT_THRESHOLDS } from '@/features/alerts/alert-check'
import { enableAlerts } from '@/features/alerts/alerts-native'
import { useMoney } from '@/features/currency/currency'
import { useSeekerStatus } from '@/features/seeker/use-seeker-status'
import { formatTokenAmount } from '@/features/trade/amounts'
import { tradeHref } from '@/features/trade/trade-params'
import { updateSpottedWidget } from '@/features/widget/update-widget'
import { getCollectionPrices } from '@/services/collection-api'
import { changeSince, formatPct, summarize, uniqueMints, widgetRows } from './collection-math'
import { useCollection } from './collection-provider'
import type { LivePrice, SpotRecord } from './types'
import { ShareSpotControl } from '@/features/share/share-card'

const day = (ts: number) => new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const kindLabel: Record<SpotRecord['kind'], string> = { scan: 'Scanned', paper: 'Paper spot · devnet', buy: 'Bought' }
const kindTone = { scan: 'neutral', paper: 'accent', buy: 'gain' } as const

function explorerUrl(spot: SpotRecord) {
  if (!spot.signature) return null
  return spot.cluster === 'solana:devnet'
    ? `https://explorer.solana.com/tx/${spot.signature}?cluster=devnet`
    : `https://solscan.io/tx/${spot.signature}`
}

/** The Spotted segment of Portfolio: every spot with its move since, alerts and the widget feed. */
export function CollectionSection() {
  const router = useRouter()
  const toast = useToast()
  const { space } = useTheme()
  const { items, ready, remove, setAlert } = useCollection()
  const wallet = useSeekerWallet()
  const seeker = useSeekerStatus(wallet.account?.address)
  const [alertError, setAlertError] = useState<string>()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const mints = useMemo(() => uniqueMints(items), [items])
  const selected = items.find((spot) => spot.id === selectedId) ?? null

  const prices = useQuery({
    queryKey: ['collection-prices', mints],
    enabled: mints.length > 0,
    refetchInterval: 60_000,
    queryFn: ({ signal }) => getCollectionPrices(mints, signal),
  })

  useEffect(() => {
    if (ready) void updateSpottedWidget(widgetRows(items, prices.data, 4)).catch(() => undefined)
  }, [items, prices.data, ready])

  const summary = summarize(items, prices.data)

  async function changeAlert(spot: SpotRecord, thresholdPct: number) {
    setAlertError(undefined)
    if (thresholdPct === 0) return setAlert(spot.id, null)
    const result = await enableAlerts().catch(() => 'unavailable' as const)
    if (result !== 'enabled') {
      setAlertError(result === 'denied'
        ? 'Notifications are off for Spotted. Turn them on in Android settings to get price alerts.'
        : 'Price alerts are not available on this device.')
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => undefined)
      return
    }
    setAlert(spot.id, thresholdPct)
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined)
    toast.show(`Alert on: ${spot.symbol} ±${thresholdPct}%`)
  }

  function open(spot: SpotRecord) {
    if (spot.rwaId) router.push(`/stock/${spot.rwaId}` as Href)
    else if (spot.mint) router.push(tradeHref({ mint: spot.mint, symbol: spot.symbol, name: spot.name, issuer: spot.issuer }))
  }

  function confirmRemove(spot: SpotRecord) {
    Alert.alert('Remove this spot?', `${spot.symbol} will leave your Collection. This can't be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => { setSelectedId(null); remove(spot.id) } },
    ])
  }

  return (
    <>
      {seeker.data?.isGenesisHolder ? (
        <View style={{ flexDirection: 'row' }}><Badge tone="accent" icon={BadgeCheck}>Genesis spotter</Badge></View>
      ) : null}

      {ready && items.length === 0 ? (
        <EmptyState
          icon={ScanLine}
          title="Nothing spotted yet"
          body="Point your camera at something you buy, or search a company. Every spot, paper spot and buy lands here with its price, so you can see how it moved since."
          action={
            <>
              <Button title="Open camera" icon={ScanLine} onPress={() => router.push('/spot' as Href)} />
              <Button variant="secondary" title="Search companies" icon={Search} onPress={() => router.push('/search')} />
            </>
          }
        />
      ) : null}

      {items.length > 0 ? (
        <Card>
          <Label muted>Since you spotted</Label>
          <Display tabular tone={summary.avgChangePct === null ? undefined : summary.avgChangePct < 0 ? 'loss' : 'gain'}>
            {formatPct(summary.avgChangePct)}
          </Display>
          <Caption muted>Average move across {summary.pricedCount} of {summary.count} spots.</Caption>
          <StatGrid>
            <StatTile label="Spots" value={String(summary.count)} />
            <StatTile label="Priced" value={String(summary.pricedCount)} />
            <StatTile
              label="Best spot"
              value={summary.best ? `${summary.best.spot.symbol} ${formatPct(summary.best.changePct)}` : '—'}
              tone={summary.best ? (summary.best.changePct < 0 ? 'loss' : 'gain') : undefined}
            />
          </StatGrid>
          {prices.error ? <Notice tone="error">{prices.error.message}</Notice> : null}
          <Attribution kind="onchain" />
        </Card>
      ) : null}

      {alertError ? <Notice tone="error">{alertError}</Notice> : null}

      {items.map((spot) => (
        <SpotCard key={spot.id} spot={spot} live={spot.mint ? prices.data?.[spot.mint] : undefined} onOpen={() => open(spot)} onMore={() => setSelectedId(spot.id)} />
      ))}

      <Sheet visible={selected !== null} onClose={() => setSelectedId(null)} title={selected ? selected.symbol : undefined}>
        {selected ? (
          <>
            {selected.mint ? <View style={{ gap: space.s }}>
              <Label muted>Price alert</Label>
              <Segmented
                label={`Price alert for ${selected.symbol}`}
                value={selected.alert?.thresholdPct ?? 0}
                onChange={(pct) => { void changeAlert(selected, pct) }}
                options={[{ value: 0, label: 'Off' }, ...ALERT_THRESHOLDS.map((pct) => ({ value: pct, label: `±${pct}%` }))]}
              />
              <Caption muted>Get a notification when the price moves this far from your spot price.</Caption>
            </View> : null}
            <Button variant="secondary" icon={SquareArrowOutUpRight} title="Open" onPress={() => { setSelectedId(null); open(selected) }} />
            <ShareSpotControl data={{
              company: selected.company ?? selected.name, symbol: selected.symbol, onSolana: !!selected.mint,
              status: { kind: 'spotted', changePct: changeSince(selected.priceUsd, selected.mint ? prices.data?.[selected.mint]?.priceUsd : undefined), timestamp: selected.ts },
            }} />
            {explorerUrl(selected) ? (
              <Button
                variant="secondary"
                icon={ExternalLink}
                title={selected.cluster === 'solana:devnet' ? 'View on Solana Explorer' : 'View on Solscan'}
                onPress={() => { void Linking.openURL(explorerUrl(selected)!).catch(() => undefined) }}
              />
            ) : null}
            <Button variant="danger" icon={Trash2} title="Remove" onPress={() => confirmRemove(selected)} />
          </>
        ) : null}
      </Sheet>
    </>
  )
}

function SpotCard({ spot, live, onOpen, onMore }: {
  spot: SpotRecord
  live: LivePrice | undefined
  onOpen: () => void
  onMore: () => void
}) {
  const { space } = useTheme()
  const money = useMoney()
  const now = live?.priceUsd ?? null
  const change = changeSince(spot.priceUsd, now)

  return (
    <Card onPress={onOpen} accessibilityLabel={`${spot.symbol}, open`}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
        <View style={{ flex: 1 }}>
          <ListRow
            left={<TokenLogo label={spot.symbol} />}
            title={spot.symbol}
            subtitle={[spot.company ?? spot.name, spot.issuer].filter(Boolean).join(' · ')}
            right={<ChangePill value={change} size="sm" />}
          />
        </View>
        <IconButton icon={EllipsisVertical} label={`More for ${spot.symbol}`} onPress={onMore} />
      </View>
      <Body tabular>
        {spot.priceUsd !== null ? `Spotted ${money.format(spot.priceUsd)} · ${day(spot.ts)}` : `Spotted ${day(spot.ts)}`}
        {now !== null ? ` → now ${money.format(now)}` : ''}
      </Body>
      {spot.kind === 'buy' && spot.status !== 'failed' && spot.amount ? (
        <Caption muted tabular>You hold {formatTokenAmount(spot.amount)} {spot.symbol}{now !== null ? ` · worth ${money.format(spot.amount * now)}` : ''}</Caption>
      ) : null}
      <View style={{ flexDirection: 'row', gap: space.s, flexWrap: 'wrap' }}>
        <Badge tone={kindTone[spot.kind]}>{kindLabel[spot.kind]}</Badge>
        {spot.status === 'failed' ? <Badge tone="loss">Transaction failed</Badge> : null}
        {spot.status === 'confirmed' ? <Badge tone="gain">Confirmed</Badge> : null}
        {spot.status === 'pending' ? <Badge>Confirmation pending</Badge> : null}
        {spot.alert ? <Badge>{`Alert ±${spot.alert.thresholdPct}%`}</Badge> : null}
      </View>
      <Attribution kind="onchain" />
    </Card>
  )
}
