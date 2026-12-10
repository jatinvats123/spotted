import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { Check, ShoppingBag } from 'lucide-react-native'
import { useEffect, useRef } from 'react'
import { View } from 'react-native'
import {
  AppHeader, Attribution, Badge, BodyStrong, Button, Caption, Card, CopyField, Disclosure, Display, H1, H2, ListRow, Notice,
  PriceText, Screen, Skeleton, StatGrid, StatTile, TokenLogo, formatCompactUsd, formatUsd,
} from '@/components/ui'
import { useTheme } from '@/constants/spotted-theme'
import { useCollection } from '@/features/collection/collection-provider'
import { addScanIfNew } from '@/features/collection/scan-dedupe'
import { PriceChart } from '@/features/stock/price-chart'
import { MIN_SOLANA_LIQUIDITY_USD, premiumPercent, recommend } from '@/features/stock/recommend'
import { tradeHref } from '@/features/trade/trade-params'
import { getStock, getStockChart, type StockVersion } from '@/services/market-api'

function PremiumBadge({ value }: { value: number | null }) {
  if (value === null) return null
  const magnitude = Math.abs(value)
  const tone = magnitude <= 0.5 ? 'gain' : magnitude <= 2 ? 'warn' : 'loss'
  return (
    <Badge tone={tone}>
      {magnitude < 0.005 ? 'At market price' : magnitude.toFixed(2) + '% ' + (value > 0 ? 'premium' : 'discount')}
    </Badge>
  )
}

function VersionCard({ version, reference, lowLiquidity }: { version: StockVersion; reference: number | null; lowLiquidity?: boolean }) {
  const premium = premiumPercent(version.priceUsd, reference)
  return (
    <Card>
      <ListRow
        left={<TokenLogo uri={version.image} label={version.symbol} />}
        title={version.symbol}
        subtitle={version.issuer ?? 'Issuer unavailable'}
        right={formatUsd(version.priceUsd)}
        rightSub={<PremiumBadge value={premium} />}
      />
      {version.solanaMint ? (
        <>
          {lowLiquidity ? (
            <Notice tone="warn">
              {version.liquidityUsd === null
                ? 'Pool liquidity unavailable.'
                : 'Below the ' + formatUsd(MIN_SOLANA_LIQUIDITY_USD) + ' liquidity minimum.'}
            </Notice>
          ) : null}
          <StatGrid>
            <StatTile label="Pool liquidity" value={formatCompactUsd(version.liquidityUsd)} />
            <StatTile label="24h volume" value={formatCompactUsd(version.volume24hUsd)} />
            <StatTile label="GT Score" value={version.gtScore === null ? '—' : String(Math.round(version.gtScore))} />
            <StatTile label="Holders" value={version.holders === null ? '—' : version.holders.toLocaleString('en-US')} />
          </StatGrid>
          <CopyField label="Solana mint" value={version.solanaMint} />
          <Attribution kind="onchain" />
        </>
      ) : (
        <Attribution kind="market" />
      )}
    </Card>
  )
}

export default function StockScreen() {
  const router = useRouter()
  const { colors, space } = useTheme()
  const { id, from } = useLocalSearchParams<{ id: string; from?: string }>()
  const collection = useCollection()
  const scanSaved = useRef(false)
  const stock = useQuery({
    queryKey: ['stock-detail', id],
    queryFn: ({ signal }) => getStock(id, signal),
    staleTime: 45_000,
    retry: false,
  })
  const chart = useQuery({
    queryKey: ['stock-chart', id],
    queryFn: ({ signal }) => getStockChart(id, signal),
    staleTime: 10 * 60_000,
    retry: false,
  })
  const data = stock.data
  const reference = data?.referencePrice ?? null
  const versions = data?.versions ?? []
  const { best, ranked, reasons } = recommend(versions, reference)
  const eligible = new Set(ranked.map(({ version }) => version.tokenId))
  const otherSolana = versions.filter((version) => version.solanaMint && !eligible.has(version.tokenId))
  const otherChains = versions.filter((version) => !version.solanaMint)
  const heroImage = best?.version.image ?? versions.find((version) => version.image)?.image ?? null

  // A stock opened from a camera scan lands in the Collection once per screen mount.
  useEffect(() => {
    if (from !== 'scan' || scanSaved.current || !collection.ready || !data || !best) return
    const version = best.version
    if (!version.solanaMint) return
    scanSaved.current = true
    addScanIfNew(collection, {
      kind: 'scan',
      symbol: version.symbol,
      name: version.name,
      mint: version.solanaMint,
      rwaId: version.rwaId,
      company: data.company,
      ticker: data.ticker,
      issuer: version.issuer ?? undefined,
      priceUsd: version.priceUsd,
    })
  }, [from, collection, data, best])

  function refresh() {
    void stock.refetch()
    void chart.refetch()
  }

  return (
    <Screen header={<AppHeader back />} refresh={{ active: stock.isRefetching || chart.isRefetching, run: refresh }}>
      {!data ? (
        stock.isPending ? (
          <View accessible accessibilityLabel="Loading stock" style={{ gap: space.l }}>
            <Skeleton.Circle size={56} />
            <Skeleton.Line width="60%" height={28} />
            <Skeleton.Line width="40%" height={40} />
            <Skeleton.Block height={180} />
            <Skeleton.Block height={220} />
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
              <TokenLogo uri={heroImage} label={data.company} size={56} />
              <View style={{ flex: 1, gap: space.xs }}>
                <H1 numberOfLines={2}>{data.company}</H1>
                <Badge>{data.ticker}</Badge>
              </View>
            </View>
            {reference === null ? <Display muted>—</Display> : <PriceText value={reference} size="display" />}
            <Caption muted>Tokenized market price</Caption>
          </View>

          <Card>
            <BodyStrong>7 days</BodyStrong>
            {chart.isPending ? (
              <Skeleton.Block height={140} />
            ) : chart.isError ? (
              <Button variant="secondary" size="md" title="Retry chart" onPress={() => { void chart.refetch() }} />
            ) : (
              <PriceChart points={chart.data ?? []} />
            )}
            <Attribution kind="market" />
          </Card>

          <Card>
            <H2>Best way to own on Solana</H2>
            {best ? (
              <>
                <ListRow
                  left={<TokenLogo uri={best.version.image} label={best.version.symbol} />}
                  title={best.version.symbol}
                  subtitle={best.version.issuer ?? best.version.name}
                  right={formatUsd(best.version.priceUsd)}
                  rightSub={<PremiumBadge value={best.premiumPct} />}
                />
                <View style={{ gap: space.s }}>
                  {reasons.map((reason) => (
                    <View key={reason} style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
                      <Check size={16} color={colors.gain} strokeWidth={2.6} />
                      <Caption style={{ flex: 1, fontSize: 13, lineHeight: 18 }}>{reason}</Caption>
                    </View>
                  ))}
                </View>
                <StatGrid>
                  <StatTile label="Pool liquidity" value={formatCompactUsd(best.version.liquidityUsd)} />
                  <StatTile label="24h volume" value={formatCompactUsd(best.version.volume24hUsd)} />
                  <StatTile label="GT Score" value={best.version.gtScore === null ? '—' : String(Math.round(best.version.gtScore))} />
                  <StatTile label="Holders" value={best.version.holders === null ? '—' : best.version.holders.toLocaleString('en-US')} />
                </StatGrid>
                <CopyField label="Solana mint" value={best.version.solanaMint} />
                <Caption muted>Ranked by pool liquidity, price vs market and GT Score. Not financial advice.</Caption>
                <Button
                  title={'Buy ' + best.version.symbol}
                  icon={ShoppingBag}
                  onPress={() =>
                    router.push(
                      tradeHref({
                        mint: best.version.solanaMint,
                        symbol: best.version.symbol,
                        name: best.version.name,
                        issuer: best.version.issuer ?? undefined,
                        rwaId: best.version.rwaId,
                        referencePriceUsd: reference ?? undefined,
                      }),
                    )
                  }
                />
                <Attribution kind="onchain" />
              </>
            ) : (
              <Notice tone="info" title="Not buyable on Solana right now">
                No Solana version has a price and at least {formatUsd(MIN_SOLANA_LIQUIDITY_USD)} of pool liquidity.
              </Notice>
            )}
          </Card>

          {ranked.length > 1 ? <H2>Other Solana versions</H2> : null}
          {ranked.slice(1).map(({ version }) => (
            <VersionCard key={version.tokenId} version={version} reference={reference} />
          ))}
          {otherSolana.length > 0 ? <H2>Low-liquidity Solana versions</H2> : null}
          {otherSolana.map((version) => (
            <VersionCard
              key={version.tokenId}
              version={version}
              reference={reference}
              lowLiquidity={version.liquidityUsd === null || version.liquidityUsd < MIN_SOLANA_LIQUIDITY_USD}
            />
          ))}
          {otherChains.length > 0 ? (
            <Card>
              <Disclosure title={'Other issuers (not on Solana) · ' + otherChains.length}>
                {otherChains.map((version) => (
                  <ListRow
                    key={version.tokenId}
                    left={<TokenLogo uri={version.image} label={version.symbol} size={36} />}
                    title={version.symbol}
                    subtitle={version.issuer ?? version.name}
                    right={formatUsd(version.priceUsd)}
                    rightSub={<PremiumBadge value={premiumPercent(version.priceUsd, reference)} />}
                  />
                ))}
                <Attribution kind="market" />
              </Disclosure>
            </Card>
          ) : null}
          {versions.length === 0 ? <Notice tone="info">No tokenized versions available.</Notice> : null}
        </>
      )}
    </Screen>
  )
}
