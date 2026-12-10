import { useQuery } from '@tanstack/react-query'
import { Href, useRouter } from 'expo-router'
import { useEffect, useMemo, useState } from 'react'
import { Linking, Text, View } from 'react-native'
import { Badge, Body, Button, Card, Page, Source, Title } from '@/components/spotted-ui'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { space, type, useSpottedTheme } from '@/constants/spotted-theme'
import { ALERT_THRESHOLDS } from '@/features/alerts/alert-check'
import { enableAlerts } from '@/features/alerts/alerts-native'
import { useSeekerStatus } from '@/features/seeker/use-seeker-status'
import { formatTokenAmount } from '@/features/trade/amounts'
import { tradeHref } from '@/features/trade/trade-params'
import { Chips, Label, Notice } from '@/features/trade/trade-ui'
import { updateSpottedWidget } from '@/features/widget/update-widget'
import { getCollectionPrices } from '@/services/collection-api'
import { changeSince, formatPct, summarize, uniqueMints, widgetRows } from './collection-math'
import { useCollection } from './collection-provider'
import type { LivePrice, SpotRecord } from './types'

const usd = (value: number) => '$' + value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: value >= 1 ? 2 : 6 })
const day = (ts: number) => new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const kindLabel: Record<SpotRecord['kind'], string> = { scan: 'Scanned', paper: 'Paper spot · devnet', buy: 'Bought' }

export function CollectionScreen() {
  const router = useRouter()
  const colors = useSpottedTheme()
  const { items, ready, remove, setAlert } = useCollection()
  const wallet = useSeekerWallet()
  const seeker = useSeekerStatus(wallet.account?.address)
  const [alertError, setAlertError] = useState<string>()
  const mints = useMemo(() => uniqueMints(items), [items])

  const prices = useQuery({
    queryKey: ['collection-prices', mints],
    enabled: mints.length > 0,
    refetchInterval: 60_000,
    queryFn: ({ signal }) => getCollectionPrices(mints, signal),
  })

  useEffect(() => {
    if (ready) void updateSpottedWidget(widgetRows(items, prices.data)).catch(() => undefined)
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
      return
    }
    setAlert(spot.id, thresholdPct)
  }

  return (
    <Page refresh={{ active: prices.isRefetching, run: () => { void prices.refetch() } }}>
      <Title>Collection</Title>
      {seeker.data?.isGenesisHolder ? <Badge>Seeker Genesis spotter</Badge> : null}

      {ready && items.length === 0 ? (
        <Card>
          <Body strong>Nothing spotted yet</Body>
          <Body muted>Point your camera at something you buy, or search a company. Every spot, paper spot and buy lands here with its price, so you can see how it moved since.</Body>
          <Button title="Open Spot" onPress={() => router.push('/spot' as Href)} />
          <Button secondary title="Search companies" onPress={() => router.push('/search')} />
        </Card>
      ) : null}

      {items.length > 0 ? (
        <Card>
          <Label>Since you spotted</Label>
          <Text style={{ color: summary.avgChangePct !== null && summary.avgChangePct < 0 ? colors.loss : colors.accent, fontSize: 32, fontWeight: '800' }}>
            {formatPct(summary.avgChangePct)}
          </Text>
          <Body muted>Average move across {summary.pricedCount} of {summary.count} spots.</Body>
          {summary.best ? <Body>Best spot: {summary.best.spot.symbol} {formatPct(summary.best.changePct)}</Body> : null}
          {prices.error ? <Notice tone="error">{prices.error.message}</Notice> : null}
          <Source onchain />
        </Card>
      ) : null}

      {alertError ? <Notice tone="error">{alertError}</Notice> : null}

      {items.map((spot) => (
        <SpotCard key={spot.id} spot={spot} live={prices.data?.[spot.mint]}
          onOpen={() => router.push(spot.rwaId ? (`/stock/${spot.rwaId}` as Href) : tradeHref({ mint: spot.mint, symbol: spot.symbol, name: spot.name, issuer: spot.issuer }))}
          onAlert={(pct) => { void changeAlert(spot, pct) }}
          onRemove={() => remove(spot.id)} />
      ))}
    </Page>
  )
}

function SpotCard({ spot, live, onOpen, onAlert, onRemove }: {
  spot: SpotRecord
  live: LivePrice | undefined
  onOpen: () => void
  onAlert: (thresholdPct: number) => void
  onRemove: () => void
}) {
  const colors = useSpottedTheme()
  const now = live?.priceUsd ?? null
  const change = changeSince(spot.priceUsd, now)
  const explorer = spot.signature
    ? spot.cluster === 'solana:devnet'
      ? `https://explorer.solana.com/tx/${spot.signature}?cluster=devnet`
      : `https://solscan.io/tx/${spot.signature}`
    : null

  return (
    <Card>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.small }}>
        <View style={{ flexShrink: 1 }}>
          <Body strong>{spot.symbol}</Body>
          <Body muted>{[spot.company ?? spot.name, spot.issuer].filter(Boolean).join(' · ')}</Body>
        </View>
        <Text style={{ color: change === null ? colors.muted : change < 0 ? colors.loss : colors.accent, fontSize: type.title, fontWeight: '800' }}>
          {formatPct(change)}
        </Text>
      </View>
      <Badge>{kindLabel[spot.kind]}</Badge>
      <Body>
        {spot.priceUsd !== null ? `Spotted at ${usd(spot.priceUsd)} · ${day(spot.ts)}` : `Spotted ${day(spot.ts)}`}
        {now !== null ? ` → now ${usd(now)}` : ''}
      </Body>
      {spot.kind === 'buy' && spot.amount ? (
        <Body muted>You hold {formatTokenAmount(spot.amount)} {spot.symbol}{now !== null ? ` · worth ${usd(spot.amount * now)}` : ''}</Body>
      ) : null}
      <Label>Price alert</Label>
      <Chips label={`Price alert for ${spot.symbol}`} value={spot.alert?.thresholdPct ?? 0} onChange={onAlert}
        options={[{ value: 0, label: 'Off' }, ...ALERT_THRESHOLDS.map((pct) => ({ value: pct, label: `±${pct}%` }))]} />
      <Button secondary title="Open" onPress={onOpen} />
      {explorer ? <Button secondary title={spot.cluster === 'solana:devnet' ? 'View on Solana Explorer' : 'View on Solscan'}
        onPress={() => { void Linking.openURL(explorer).catch(() => undefined) }} /> : null}
      <Button secondary title="Remove" onPress={onRemove} />
    </Card>
  )
}
