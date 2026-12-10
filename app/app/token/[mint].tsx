import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams, useRouter } from 'expo-router'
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
import { tradeHref } from '@/features/trade/trade-params'
import { dollars, getToken } from '@/services/market-api'

const tokenPrice = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 8,
})

export default function TokenScreen() {
  const router = useRouter()
  const { mint } = useLocalSearchParams<{ mint: string }>()
  const token = useQuery({
    queryKey: ['solana-token', mint],
    queryFn: ({ signal }) => getToken(mint, signal),
    staleTime: 45_000,
    retry: false,
  })
  const data = token.data
  const pool = data?.topPools[0]
  const refresh = () => {
    void token.refetch()
  }

  return (
    <Page refresh={{ active: token.isRefetching, run: refresh }}>
      <Button title="Back" secondary onPress={() => router.back()} />
      {!data ? (
        token.isPending ? (
          <Skeleton />
        ) : (
          <Card>
            <Body>{token.error?.message ?? 'Token data unavailable.'}</Body>
            <Button title="Try again" secondary onPress={refresh} />
          </Card>
        )
      ) : (
        <>
          <Title>{data.name}</Title>
          <Badge>{data.symbol.toUpperCase()}</Badge>
          <Card>
            <Body strong>{data.priceUsd === null ? 'Price unavailable' : tokenPrice.format(data.priceUsd)}</Body>
            <PriceChange value={data.change24h} />
            <Body muted>GT score · {data.gtScore ?? 'Unavailable'}</Body>
            <Body muted>Holders · {data.holders?.toLocaleString('en-US') ?? 'Unavailable'}</Body>
            <Body muted>
              Top pool liquidity · {pool?.liquidityUsd == null ? 'Unavailable' : dollars.format(pool.liquidityUsd)}
            </Body>
            <Source onchain />
          </Card>
          <Card>
            <Body strong>Solana token</Body>
            <AddressPill address={data.mint} label="Copy Solana mint" />
            <Body>Mint authority · {data.mintAuthority ? 'Reported' : 'No address reported'}</Body>
            {data.mintAuthority && <AddressPill address={data.mintAuthority} label="Copy mint authority" />}
            <Body>Freeze authority · {data.freezeAuthority ? 'Reported' : 'No address reported'}</Body>
            {data.freezeAuthority && <AddressPill address={data.freezeAuthority} label="Copy freeze authority" />}
            <Source onchain />
          </Card>
          <Button
            title={'Buy ' + data.symbol.toUpperCase()}
            onPress={() =>
              router.push(
                tradeHref({
                  mint: data.mint,
                  symbol: data.symbol.toUpperCase(),
                  name: data.name,
                }),
              )
            }
          />
        </>
      )}
    </Page>
  )
}
