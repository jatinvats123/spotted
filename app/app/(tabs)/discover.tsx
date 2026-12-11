import { useRouter } from 'expo-router'
import { ScanLine, Search } from 'lucide-react-native'
import { useMemo } from 'react'
import { FlatList, View } from 'react-native'
import { BrandMark } from '@/components/brand-mark'
import { ProfileButton } from '@/components/navigation/profile-button'
import {
  AppHeader, Attribution, Badge, Body, BodyStrong, Button, Caption, Card, ChangePill, H2, IconButton, LiquidityBar, ListRow,
  MarketStatusPill, Notice, PressableScale, Screen, SkeletonList, TokenLogo,
} from '@/components/ui'
import { useTheme } from '@/constants/spotted-theme'
import { useCollection } from '@/features/collection/collection-provider'
import { useMoney } from '@/features/currency/currency'
import { useDiscover } from '@/features/data/queries'
import { interleaveMovers, recentSpots } from '@/features/discover/discover-logic'
import { marketStatus } from '@/features/market/market-hours'
import { useNow } from '@/features/market/use-now'
import type { DiscoverItem } from '@/services/market-api'

const CARD_W = 160
const CARD_H = 120

export default function DiscoverScreen() {
  const router = useRouter()
  const money = useMoney()
  const { space } = useTheme()
  const discover = useDiscover()
  const collection = useCollection()
  const now = useNow()
  const open = marketStatus(now).open
  const data = discover.data && !discover.data.catalogPending ? discover.data : null
  const movers = useMemo(() => (data ? interleaveMovers(data.gainers, data.losers) : []), [data])
  const recent = useMemo(() => recentSpots(collection.items), [collection.items])
  const imageByMint = useMemo(() => new Map((data?.items ?? []).map((item) => [item.mint, item.image])), [data])
  const maxLiquidity = data?.mostLiquid.reduce((max, item) => Math.max(max, item.liquidityUsd ?? 0), 0) ?? null

  const openStock = (rwaId: string) => router.push({ pathname: '/stock/[id]', params: { id: rwaId } })

  return (
    <Screen
      insetBottom={false}
      header={
        <AppHeader
          large
          title="Discover"
          right={
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
              <IconButton icon={Search} label="Search stocks" onPress={() => router.push('/search')} />
              <ProfileButton />
            </View>
          }
        />
      }
      refresh={{ active: discover.isRefetching, run: () => { void discover.refetch() } }}
    >
      <Card>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
          <MarketStatusPill />
          {data?.mood ? <Badge>{`Crypto mood: ${data.mood.label} (${data.mood.value})`}</Badge> : null}
        </View>
        {!open ? <Body muted>Tokenized stocks trade 24/7 on Solana. Here&apos;s what&apos;s moving while Wall St sleeps.</Body> : null}
      </Card>

      {discover.isPending || discover.data?.catalogPending ? (
        <View style={{ gap: space.m }}>
          <SkeletonList rows={5} label="Building the market list" />
          <Caption muted>{discover.data?.catalogPending ? 'Building the market list…' : 'Loading the market…'}</Caption>
        </View>
      ) : discover.isError || !data ? (
        <View style={{ gap: space.m }}>
          <Notice tone="error" title="Couldn't load the market">{discover.error?.message ?? 'Market data unavailable.'}</Notice>
          <Button variant="secondary" title="Retry" onPress={() => { void discover.refetch() }} />
        </View>
      ) : (
        <>
          {movers.length > 0 ? (
            <View style={{ gap: space.m }}>
              <H2>{open ? 'Biggest moves' : 'Moving while Wall St sleeps'}</H2>
              <FlatList
                horizontal
                data={movers}
                keyExtractor={(item) => item.mint}
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: space.m }}
                renderItem={({ item }) => <MoverCard item={item} onPress={() => openStock(item.rwaId)} />}
              />
            </View>
          ) : null}

          {data.mostTraded.length > 0 ? (
            <Section title="Most traded on Solana">
              {data.mostTraded.slice(0, 5).map((item) => (
                <ListRow
                  key={item.mint}
                  left={<TokenLogo uri={item.image} label={item.symbol} />}
                  title={item.company}
                  subtitle={[item.symbol, item.issuer].filter(Boolean).join(' · ')}
                  right={<BodyStrong tabular>{money.format(item.priceUsd)}</BodyStrong>}
                  rightSub={<Caption muted tabular>{`Vol ${money.format(item.volume24hUsd, { compact: true })}`}</Caption>}
                  onPress={() => openStock(item.rwaId)}
                />
              ))}
            </Section>
          ) : null}

          {data.mostLiquid.length > 0 ? (
            <Section title="Deepest liquidity">
              {data.mostLiquid.slice(0, 5).map((item) => (
                <ListRow
                  key={item.mint}
                  left={<TokenLogo uri={item.image} label={item.symbol} />}
                  title={item.company}
                  subtitle={[item.symbol, item.issuer].filter(Boolean).join(' · ')}
                  right={<BodyStrong tabular>{money.format(item.liquidityUsd, { compact: true })}</BodyStrong>}
                  rightSub={<View style={{ width: 72 }}><LiquidityBar value={item.liquidityUsd} max={maxLiquidity} /></View>}
                  onPress={() => openStock(item.rwaId)}
                />
              ))}
            </Section>
          ) : null}
        </>
      )}

      {recent.length > 0 ? (
        <Section title="Recently spotted">
          {recent.map((spot) => (
            <ListRow
              key={spot.id}
              left={<TokenLogo uri={spot.mint ? imageByMint.get(spot.mint) : undefined} label={spot.symbol} />}
              title={spot.company ?? spot.name}
              subtitle={[spot.symbol, spot.issuer].filter(Boolean).join(' · ')}
              onPress={() => openStock(spot.rwaId!)}
              chevron
            />
          ))}
        </Section>
      ) : null}

      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.l }}>
          <BrandMark size={56} />
          <View style={{ flex: 1, gap: space.s }}>
            <BodyStrong>Point your camera at a product to find its stock</BodyStrong>
            <Button title="Open camera" icon={ScanLine} size="sm" onPress={() => router.navigate('/spot')} />
          </View>
        </View>
      </Card>

      <View style={{ gap: space.xs }}>
        <Attribution kind="market" />
        <Attribution kind="onchain" />
      </View>
    </Screen>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const { space } = useTheme()
  return (
    <View style={{ gap: space.s }}>
      <H2>{title}</H2>
      <Card>{children}</Card>
    </View>
  )
}

function MoverCard({ item, onPress }: { item: DiscoverItem; onPress: () => void }) {
  const money = useMoney()
  const { colors, radius, space } = useTheme()
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${item.company}, ${money.format(item.priceUsd)}, ${item.change24h === null ? '' : `${item.change24h.toFixed(2)}% in 24 hours`}`}
      style={{
        width: CARD_W, height: CARD_H, padding: space.m, borderRadius: radius.l, backgroundColor: colors.surface,
        borderWidth: 1, borderColor: colors.hairline, justifyContent: 'space-between',
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
        <TokenLogo uri={item.image} label={item.symbol} size={28} />
        <BodyStrong numberOfLines={1} style={{ flex: 1 }}>{item.symbol}</BodyStrong>
      </View>
      <BodyStrong tabular>{money.format(item.priceUsd)}</BodyStrong>
      <ChangePill value={item.change24h} size="sm" suffix="24h" />
    </PressableScale>
  )
}
