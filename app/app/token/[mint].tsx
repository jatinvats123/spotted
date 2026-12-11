import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { ShieldCheck, ShieldAlert, ShoppingBag } from 'lucide-react-native'
import { View } from 'react-native'
import {
  AppHeader, Attribution, Badge, Button, Caption, Card, ChangePill, CopyField, Display, H1, H2, ListRow, Notice, PriceText,
  Screen, Skeleton, StatGrid, StatTile, TokenLogo,
} from '@/components/ui'
import { useTheme } from '@/constants/spotted-theme'
import { useMoney } from '@/features/currency/currency'
import { tradeHref } from '@/features/trade/trade-params'
import { getToken } from '@/services/market-api'

/** GeckoTerminal reports authorities as "yes"/"no" (or an address); null means it wasn't reported. */
function authority(value: string | null) {
  if (value === null || value === '') return { state: 'unknown' as const, text: 'Not reported' }
  if (value.toLowerCase() === 'no') return { state: 'renounced' as const, text: 'Renounced' }
  return { state: 'held' as const, text: 'Held by the issuer' }
}

function AuthorityRow({ label, value }: { label: string; value: string | null }) {
  const { colors } = useTheme()
  const { state, text } = authority(value)
  const Icon = state === 'renounced' ? ShieldCheck : ShieldAlert
  const color = state === 'renounced' ? colors.gain : state === 'held' ? colors.warn : colors.muted
  const address = value && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value) ? value : null
  return (
    <>
      <ListRow left={<Icon size={22} color={color} />} title={label} subtitle={text} />
      {address ? <CopyField label={label} value={address} /> : null}
    </>
  )
}

export default function TokenScreen() {
  const router = useRouter()
  const { space } = useTheme()
  const money = useMoney()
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
  const symbol = data?.symbol.toUpperCase() ?? ''

  return (
    <Screen
      header={<AppHeader back />}
      refresh={{ active: token.isRefetching, run: refresh }}
      footer={data ? (
        <Button
          title={'Buy ' + symbol}
          icon={ShoppingBag}
          onPress={() => router.push(tradeHref({ mint: data.mint, symbol, name: data.name }))}
        />
      ) : undefined}
    >
      {!data ? (
        token.isPending ? (
          <View accessible accessibilityLabel="Loading token" style={{ gap: space.l }}>
            <Skeleton.Circle size={56} />
            <Skeleton.Line width="60%" height={28} />
            <Skeleton.Block height={200} />
          </View>
        ) : (
          <View style={{ gap: space.m }}>
            <Notice tone="error" title="Couldn't load this token">{token.error?.message ?? 'Token data unavailable.'}</Notice>
            <Button variant="secondary" title="Try again" onPress={refresh} />
          </View>
        )
      ) : (
        <>
          <View style={{ gap: space.s }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
              <TokenLogo uri={data.image} label={symbol} size={56} />
              <View style={{ flex: 1, gap: space.xs }}>
                <H1 numberOfLines={2}>{data.name}</H1>
                <Badge>{symbol}</Badge>
              </View>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, flexWrap: 'wrap' }}>
              {data.priceUsd === null ? <Display muted>—</Display> : <PriceText value={data.priceUsd} size="display" format={money.format} />}
              <ChangePill value={data.change24h} suffix="24h" />
            </View>
            <Attribution kind="onchain" />
          </View>

          <Card>
            <StatGrid>
              <StatTile label="Price" value={money.format(data.priceUsd)} />
              <StatTile label="24h change" value={data.change24h === null ? '—' : (data.change24h >= 0 ? '+' : '−') + Math.abs(data.change24h).toFixed(2) + '%'} tone={data.change24h === null ? undefined : data.change24h < 0 ? 'loss' : 'gain'} />
              <StatTile label="GT Score" value={data.gtScore === null ? '—' : String(Math.round(data.gtScore))} />
              <StatTile label="Holders" value={data.holders === null ? '—' : data.holders.toLocaleString('en-US')} />
              <StatTile label="Top pool liquidity" value={money.format(pool?.liquidityUsd, { compact: true })} hint={pool?.name} />
            </StatGrid>
            <Attribution kind="onchain" />
          </Card>

          <Card>
            <H2>Token controls</H2>
            <AuthorityRow label="Mint authority" value={data.mintAuthority} />
            <AuthorityRow label="Freeze authority" value={data.freezeAuthority} />
            <Caption muted>
              Regulated tokenized stocks let the issuer mint, redeem and freeze tokens for compliance. For other tokens, an active mint authority means more can be created.
            </Caption>
            <CopyField label="Solana mint" value={data.mint} />
            <Attribution kind="onchain" />
          </Card>
        </>
      )}
    </Screen>
  )
}
