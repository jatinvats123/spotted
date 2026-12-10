import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import { Text } from 'react-native'
import {
  AddressPill,
  Badge,
  Body,
  Button,
  Card,
  Page,
  PriceChange,
  Skeleton,
  Source,
  Title,
} from '@/components/spotted-ui'
import { useSpottedTheme } from '@/constants/spotted-theme'
import { useCollection } from '@/features/collection/collection-provider'
import { addScanIfNew } from '@/features/collection/scan-dedupe'
import { PriceChart } from '@/features/stock/price-chart'
import { MIN_SOLANA_LIQUIDITY_USD, premiumPercent, recommend } from '@/features/stock/recommend'
import { tradeHref } from '@/features/trade/trade-params'
import { dollars, getStock, getStockChart, type StockVersion } from '@/services/market-api'

function Premium({ value }: { value: number }) {
  const colors = useSpottedTheme()
  const magnitude = Math.abs(value)
  const color =
    magnitude <= 0.5
      ? colors.accent
      : magnitude <= 2
        ? colors.accentText === '#FFFFFF'
          ? '#8C5500'
          : '#FFD382'
        : colors.loss
  return (
    <Text style={{ color, fontWeight: '700' }}>
      {value === 0 ? 'At reference price' : magnitude.toFixed(2) + '% ' + (value > 0 ? 'premium' : 'discount')}
    </Text>
  )
}

function VersionCard({
  version,
  reference,
  lowLiquidity,
}: {
  version: StockVersion
  reference: number | null
  lowLiquidity?: boolean
}) {
  const premium = premiumPercent(version.priceUsd, reference)
  return (
    <Card>
      <Badge>{version.symbol}</Badge>
      <Body strong>{version.name}</Body>
      <Body muted>{version.issuer ?? 'Issuer unavailable'}</Body>
      <Body strong>{version.priceUsd === null ? 'Price unavailable' : dollars.format(version.priceUsd)}</Body>
      {premium !== null && <Premium value={premium} />}
      <PriceChange value={version.change24h} />
      {version.priceSource === 'coingecko' && <Source />}
      {version.solanaMint && (
        <>
          {lowLiquidity && (
            <Body>
              {version.liquidityUsd === null
                ? 'Pool liquidity unavailable'
                : 'Below the ' + dollars.format(MIN_SOLANA_LIQUIDITY_USD) + ' liquidity minimum'}
            </Body>
          )}
          <Body muted>
            Top pool liquidity · {version.liquidityUsd === null ? 'Unavailable' : dollars.format(version.liquidityUsd)}
          </Body>
          <Body muted>
            Top pool 24h volume · {version.volume24hUsd === null ? 'Unavailable' : dollars.format(version.volume24hUsd)}
          </Body>
          {version.gtScore !== null && <Body muted>GT score · {version.gtScore}</Body>}
          {version.holders !== null && <Body muted>Holders · {version.holders.toLocaleString('en-US')}</Body>}
          <AddressPill address={version.solanaMint} label="Copy Solana mint" />
          <Source onchain />
        </>
      )}
    </Card>
  )
}

export default function StockScreen() {
  const router = useRouter()
  const { id, from } = useLocalSearchParams<{ id: string; from?: string }>()
  const [showOther, setShowOther] = useState(false)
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
    <Page refresh={{ active: stock.isRefetching || chart.isRefetching, run: refresh }}>
      <Button secondary title="Back" onPress={() => router.back()} />
      {!data ? (
        stock.isPending ? (
          <Skeleton />
        ) : (
          <Card>
            <Body>{stock.error?.message ?? 'Stock data unavailable.'}</Body>
            <Button secondary title="Try again" onPress={refresh} />
          </Card>
        )
      ) : (
        <>
          <Title>{data.company}</Title>
          <Badge>{data.ticker}</Badge>
          <Card>
            <Body muted>Tokenized market reference</Body>
            <Body strong>{reference === null ? 'Price unavailable' : dollars.format(reference)}</Body>
            <Body muted>7-day price</Body>
            {chart.isPending ? <Body muted>Loading chart…</Body> : <PriceChart points={chart.data ?? []} />}
            {chart.isError && (
              <Button
                secondary
                title="Retry chart"
                onPress={() => {
                  void chart.refetch()
                }}
              />
            )}
            <Source />
          </Card>
          <Card>
            <Body strong>Which one should I buy?</Body>
            {best ? (
              <>
                <Badge>{best.version.symbol}</Badge>
                <Body strong>{best.version.name}</Body>
                {reasons.map((reason) => (
                  <Body key={reason} muted>
                    {reason}
                  </Body>
                ))}
                <Source />
                <Source onchain />
                <Button
                  title={'Buy ' + best.version.symbol}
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
              </>
            ) : (
              <Body>Not buyable on Solana right now</Body>
            )}
          </Card>
          {ranked.length > 0 && <Body strong>Ranked Solana versions</Body>}
          {ranked.map(({ version }) => (
            <VersionCard key={version.tokenId} version={version} reference={reference} />
          ))}
          {otherSolana.length > 0 && <Body strong>Other Solana versions</Body>}
          {otherSolana.map((version) => (
            <VersionCard
              key={version.tokenId}
              version={version}
              reference={reference}
              lowLiquidity={version.liquidityUsd === null || version.liquidityUsd < MIN_SOLANA_LIQUIDITY_USD}
            />
          ))}
          {otherChains.length > 0 && (
            <Button
              secondary
              title={(showOther ? 'Hide' : 'Show') + ' other issuers (not on Solana) · ' + otherChains.length}
              onPress={() => setShowOther(!showOther)}
            />
          )}
          {showOther &&
            otherChains.map((version) => <VersionCard key={version.tokenId} version={version} reference={reference} />)}
          {versions.length === 0 && <Body muted>No tokenized versions available.</Body>}
        </>
      )}
    </Page>
  )
}
