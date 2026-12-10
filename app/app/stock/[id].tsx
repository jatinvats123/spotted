import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { AddressPill, Badge, Body, Button, Card, Page, PriceChange, Skeleton, Source, Title } from '@/components/spotted-ui'
import { dollars, getStock } from '@/services/market-api'

export default function StockScreen() {
  const router = useRouter()
  const { id } = useLocalSearchParams<{ id: string }>()
  const stock = useQuery({
    queryKey: ['stock-detail', id],
    queryFn: ({ signal }) => getStock(id, signal),
    staleTime: 45_000,
    retry: false,
  })
  const versions = [...(stock.data?.versions ?? [])].sort((a, b) => Number(!!b.solanaMint) - Number(!!a.solanaMint))

  return (
    <Page refresh={{ active: stock.isRefetching, run: () => { void stock.refetch() } }}>
      <Button secondary title="Back" onPress={() => router.back()} />
      {stock.isPending ? <Skeleton /> : stock.isError ? (
        <Card>
          <Body>{stock.error.message}</Body>
          <Button secondary title="Try again" onPress={() => { void stock.refetch() }} />
        </Card>
      ) : (
        <>
          <Title>{stock.data.company}</Title>
          <Badge>{stock.data.ticker}</Badge>
          {stock.data.referencePrice !== null && (
            <Card>
              <Body muted>Tokenized market reference</Body>
              <Body strong>{dollars.format(stock.data.referencePrice)}</Body>
              <Source />
            </Card>
          )}
          <Body strong>Tokenized versions</Body>
          {versions.length === 0 && <Body muted>No tokenized versions available.</Body>}
          {versions.map((version) => (
            <Card key={version.tokenId}>
              <Badge>{version.symbol}</Badge>
              <Body strong>{version.name}</Body>
              <Body muted>{version.issuer ?? 'Issuer unavailable'}</Body>
              <Body strong>{version.priceUsd === null ? 'Price unavailable' : dollars.format(version.priceUsd)}</Body>
              <PriceChange value={version.change24h} />
              {version.priceSource && <Source onchain={version.priceSource === 'geckoterminal'} />}
              {version.solanaMint ? (
                <>
                  <AddressPill address={version.solanaMint} label="Copy Solana mint" />
                  <Body muted>{version.liquidityUsd === null ? 'Pool liquidity unavailable' : 'Top pool liquidity · ' + dollars.format(version.liquidityUsd)}</Body>
                  {version.volume24hUsd !== null && <Body muted>Top pool 24h volume · {dollars.format(version.volume24hUsd)}</Body>}
                  {version.priceSource !== 'geckoterminal' && <Source onchain />}
                </>
              ) : <Body muted>No Solana mint listed</Body>}
            </Card>
          ))}
        </>
      )}
    </Page>
  )
}
