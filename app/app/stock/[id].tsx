import { useQueryClient } from '@tanstack/react-query'
import * as Haptics from 'expo-haptics'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { ArrowDownLeft, Bell, BellRing, ShoppingBag } from 'lucide-react-native'
import { useMemo, useState } from 'react'
import { View } from 'react-native'
import {
  AppHeader, Attribution, Badge, Button, Caption, Card, ChangePill, Display, H1, IconButton, InteractiveChart, MarketStatusPill,
  Notice, PriceText, Screen, Segmented, Skeleton, StickyActionBar, TokenLogo, useToast, type ChartPoint,
} from '@/components/ui'
import { useTheme } from '@/constants/spotted-theme'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { enableAlerts } from '@/features/alerts/alerts-native'
import { useCollection } from '@/features/collection/collection-provider'
import { changeSince } from '@/features/collection/collection-math'
import { useMoney } from '@/features/currency/currency'
import { usePortfolio, useStock, useStockChart, useToken, useTokenOhlcv } from '@/features/data/queries'
import { closedSpans, marketStatus } from '@/features/market/market-hours'
import { useNow } from '@/features/market/use-now'
import { usePortfolioAddress } from '@/features/portfolio/use-portfolio-address'
import { pnlPctOfCost } from '@/features/portfolio/portfolio-logic'
import { ShareSpotControl } from '@/features/share/share-card'
import type { ShareStatus } from '@/features/share/share-status'
import { recommend } from '@/features/stock/recommend'
import { AboutCard, ActivityCard, BestWayCard, FairPriceCard, HoldersCard, IssuerCard, VersionsCard } from '@/features/stock/stock-cards'
import { changePct, sellableMint } from '@/features/stock/stock-math'
import { tradeHref } from '@/features/trade/trade-params'
import type { ChartRange } from '@/services/market-api'

const RANGES: { value: ChartRange; label: string }[] = [
  { value: '1D', label: '1D' }, { value: '1W', label: '1W' }, { value: '1M', label: '1M' }, { value: '3M', label: '3M' },
]
const ALERT_PCT = 5

export default function StockScreen() {
  const router = useRouter()
  const toast = useToast()
  const money = useMoney()
  const queryClient = useQueryClient()
  const { space } = useTheme()
  const { id } = useLocalSearchParams<{ id: string }>()
  const collection = useCollection()
  const { account } = useSeekerWallet()
  const [range, setRange] = useState<ChartRange>('1W')
  const [scrub, setScrub] = useState<ChartPoint | null>(null)

  const stock = useStock(id)
  const data = stock.data
  const { best, reasons } = useMemo(
    () => recommend(data?.versions ?? [], data?.fair.referenceKind ?? null, (usd) => money.format(usd, { compact: true })),
    [data, money],
  )
  const bestVersion = best?.version ?? null
  const mint = bestVersion?.solanaMint ?? null
  const ohlcv = useTokenOhlcv(mint, range)
  const candles: ChartPoint[] = useMemo(() => ohlcv.data?.candles.map((c) => ({ t: c.t, c: c.c })) ?? [], [ohlcv.data])
  const noCandles = !!data && (!mint || (ohlcv.isSuccess && candles.length < 2))
  const fallback = useStockChart(id, noCandles)
  const fallbackPoints: ChartPoint[] = useMemo(() => fallback.data?.map(([t, c]) => ({ t, c })) ?? [], [fallback.data])
  const points = noCandles ? fallbackPoints : candles
  const token = useToken(mint)
  const portfolioAddress = usePortfolioAddress()
  const portfolio = usePortfolio(portfolioAddress)

  const now = useNow()
  const status = marketStatus(now)
  const shading = useMemo(
    () => (range === '1D' || range === '1W') && points.length > 1 ? closedSpans(points[0].t, points[points.length - 1].t) : [],
    [range, points],
  )
  const first = points[0]?.c ?? null
  const last = points[points.length - 1]?.c ?? null
  const shownPrice = scrub?.c ?? bestVersion?.priceUsd ?? data?.referencePrice ?? null
  const shownChange = scrub ? changePct(first, scrub.c) : changePct(first, last)

  const heldMints = useMemo(() => new Set((portfolio.data?.holdings ?? []).filter((h) => (h.balance ?? 0) > 0).map((h) => h.mint)), [portfolio.data])
  const sellMint = data ? sellableMint(data.versions.map((v) => v.solanaMint), mint, heldMints) : null
  const sellVersion = sellMint ? data?.versions.find((v) => v.solanaMint === sellMint) ?? null : null

  const record = collection.items.find((item) => item.rwaId === id && item.mint)
  const alertOn = !!record?.alert
  const owned = account && account.address === portfolioAddress ? portfolio.data?.holdings.find((holding) => holding.mint === sellMint) : undefined
  const ownedPnl = owned ? pnlPctOfCost(owned.valueUsd, owned.unrealizedPnlUsd) : null
  const spotChange = record && record.mint === mint ? changeSince(record.priceUsd, bestVersion?.priceUsd) : null
  const shareStatus: ShareStatus = ownedPnl !== null
    ? { kind: 'owned', pnlPct: ownedPnl }
    : record && spotChange !== null
      ? { kind: 'spotted', changePct: spotChange, timestamp: record.ts }
      : { kind: 'fresh', verdict: bestVersion?.verdict }

  async function toggleAlert() {
    if (record?.alert) {
      collection.setAlert(record.id, null)
      toast.show('Price alert off')
      return
    }
    const result = await enableAlerts().catch(() => 'unavailable' as const)
    if (result !== 'enabled') {
      toast.show(result === 'denied' ? 'Notifications are off for Spotted in Android settings.' : 'Price alerts are not available on this device.', 'error')
      return
    }
    let target = record
    if (!target) {
      if (!bestVersion?.solanaMint || !data) return
      target = collection.add({
        kind: 'scan', symbol: bestVersion.symbol, name: bestVersion.name, mint: bestVersion.solanaMint, rwaId: bestVersion.rwaId,
        company: data.company, ticker: data.ticker, issuer: bestVersion.issuer ?? undefined, priceUsd: bestVersion.priceUsd,
      })
    }
    collection.setAlert(target.id, ALERT_PCT)
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined)
    toast.show(`Alert on: ${target.symbol} ±${ALERT_PCT}%`)
  }

  function refresh() {
    void stock.refetch()
    if (mint) {
      void queryClient.invalidateQueries({ queryKey: ['token-ohlcv', mint] })
      void queryClient.invalidateQueries({ queryKey: ['token-activity', mint] })
      void queryClient.invalidateQueries({ queryKey: ['token-holders', mint] })
      void queryClient.invalidateQueries({ queryKey: ['token', mint] })
    }
    void fallback.refetch()
    if (portfolioAddress) void portfolio.refetch()
  }

  const canAlert = !!record || !!bestVersion?.solanaMint
  const footer = data && bestVersion?.solanaMint ? (
    <StickyActionBar>
      <View style={{ flexDirection: 'row', gap: space.s }}>
        {sellVersion?.solanaMint ? (
          <View style={{ flex: 1 }}>
            <Button
              variant="secondary"
              title="Sell"
              icon={ArrowDownLeft}
              onPress={() => router.push(tradeHref({
                mint: sellVersion.solanaMint!, symbol: sellVersion.symbol, name: sellVersion.name, issuer: sellVersion.issuer ?? undefined,
                rwaId: sellVersion.rwaId, referencePriceUsd: data.referencePrice ?? undefined, side: 'sell',
              }))}
            />
          </View>
        ) : null}
        <View style={{ flex: sellVersion ? 2 : 1 }}>
          <Button
            title={`Buy ${bestVersion.symbol}`}
            icon={ShoppingBag}
            onPress={() => router.push(tradeHref({
              mint: bestVersion.solanaMint!, symbol: bestVersion.symbol, name: bestVersion.name, issuer: bestVersion.issuer ?? undefined,
              rwaId: bestVersion.rwaId, referencePriceUsd: data.referencePrice ?? undefined,
            }))}
          />
        </View>
      </View>
    </StickyActionBar>
  ) : undefined

  return (
    <Screen
      header={
        <AppHeader
          back
          right={(
            <View style={{ flexDirection: 'row' }}>
              {data ? <ShareSpotControl icon data={{
                company: data.company, symbol: bestVersion?.symbol ?? data.ticker, image: bestVersion?.image,
                onSolana: !!mint, status: shareStatus,
              }} /> : null}
              {canAlert ? <IconButton icon={alertOn ? BellRing : Bell} label={alertOn ? 'Turn off price alert' : `Alert me at ±${ALERT_PCT}%`}
                tone={alertOn ? 'accent' : undefined} onPress={() => { void toggleAlert() }} /> : null}
            </View>
          )}
        />
      }
      footer={footer}
      refresh={{ active: stock.isRefetching, run: refresh }}
    >
      {!data ? (
        stock.isPending ? (
          <View accessible accessibilityLabel="Loading stock" style={{ gap: space.l }}>
            <Skeleton.Circle size={56} />
            <Skeleton.Line width="60%" height={28} />
            <Skeleton.Line width="40%" height={48} />
            <Skeleton.Block height={280} />
            <Skeleton.Block height={260} />
          </View>
        ) : (
          <View style={{ gap: space.m }}>
            <Notice tone="error" title="Couldn't load this stock">{stock.error?.message ?? 'Stock data unavailable.'}</Notice>
            <Button variant="secondary" title="Try again" onPress={refresh} />
          </View>
        )
      ) : (
        <>
          <View style={{ gap: space.s }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
              <TokenLogo uri={bestVersion?.image ?? data.versions.find((v) => v.image)?.image} label={data.company} size={56} />
              <View style={{ flex: 1, gap: space.xs }}>
                <H1 numberOfLines={2}>{data.company}</H1>
                <View style={{ flexDirection: 'row', gap: space.s, flexWrap: 'wrap', alignItems: 'center' }}>
                  <Badge>{data.ticker}</Badge>
                  <MarketStatusPill />
                </View>
              </View>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, flexWrap: 'wrap' }}>
              {shownPrice === null ? <Display muted>—</Display> : <PriceText value={shownPrice} size="display" countUp flash={!scrub} format={(v) => money.format(v)} />}
              <ChangePill value={shownChange} suffix={scrub ? undefined : range} />
            </View>
            <Caption muted>{bestVersion?.solanaMint ? `${bestVersion.symbol} on Solana · GeckoTerminal` : 'Tokenized market price (all chains)'}</Caption>
            <Attribution kind={bestVersion?.solanaMint ? 'onchain' : 'market'} />
          </View>

          <Card>
            <Segmented label="Chart range" value={range} onChange={(r) => { setScrub(null); setRange(r) }} options={RANGES} size="sm" />
            {(mint && ohlcv.isPending) || (noCandles && fallback.isPending) ? (
              <Skeleton.Block height={220} />
            ) : (
              <InteractiveChart candles={points} height={220} onScrub={setScrub} shading={shading} formatValue={(v) => money.format(v)} />
            )}
            {noCandles && fallbackPoints.length > 1 ? <Caption muted>Tokenized market price (all chains) · 7 days</Caption> : null}
            <Caption muted>Long-press the chart to see prices.</Caption>
            <Attribution kind={noCandles ? 'market' : 'onchain'} />
          </Card>

          {bestVersion ? <FairPriceCard version={bestVersion} fair={data.fair} marketOpen={status.open} /> : null}
          {bestVersion ? <BestWayCard version={bestVersion} reasons={reasons} /> : (
            <Notice tone="info" title="Not buyable on Solana right now">No Solana version has a price and enough pool liquidity.</Notice>
          )}
          <VersionsCard versions={data.versions} />
          {mint ? <ActivityCard mint={mint} /> : null}
          {mint ? <HoldersCard mint={mint} /> : null}
          {mint ? <AboutCard mint={mint} token={token.data} loading={token.isPending} /> : null}
          {bestVersion?.issuer ? <IssuerCard name={bestVersion.issuer} /> : null}
        </>
      )}
    </Screen>
  )
}
