import { Href, useRouter } from 'expo-router'
import { ScanLine, Wallet } from 'lucide-react-native'
import { useMemo, useState } from 'react'
import { View } from 'react-native'
import {
  Attribution, Badge, BodyStrong, Button, Caption, Card, ChangePill, Disclosure, EmptyState, Label, ListRow, Notice, PriceText,
  Sheet, SkeletonList, StatGrid, StatTile, TokenLogo, type BadgeTone,
} from '@/components/ui'
import { useTheme } from '@/constants/spotted-theme'
import { useCollection } from '@/features/collection/collection-provider'
import { useMoney } from '@/features/currency/currency'
import { useDiscover } from '@/features/data/queries'
import { ConnectWalletButton } from '@/features/seeker/connect-button'
import { useSkrName } from '@/features/seeker/use-skr-name'
import { walletDisplayName } from '@/features/seeker/wallet-display'
import { formatTokenAmount } from '@/features/trade/amounts'
import { tradeHref } from '@/features/trade/trade-params'
import type { Holding, Portfolio } from '@/services/market-api'
import { pnlLabel, pnlPctOfCost, rwaIdForMint, splitHoldings } from './portfolio-logic'

type Query = { data: Portfolio | undefined; isPending: boolean; error: Error | null; refetch: () => unknown }

export function OwnedSection({ address, devnet, query }: {
  address: string | undefined
  devnet: boolean
  query: Query
}) {
  const router = useRouter()
  const money = useMoney()
  const { space } = useTheme()
  const discover = useDiscover()
  const collection = useCollection()
  const skrName = useSkrName(address)
  const [selectedMint, setSelectedMint] = useState<string | null>(null)
  const data = query.data
  const { stocks, other } = useMemo(() => splitHoldings(data?.holdings ?? []), [data])
  const selected = stocks.find((h) => h.mint === selectedMint) ?? null
  const catalog = discover.data && !discover.data.catalogPending ? discover.data.items : []

  if (!address) {
    return (
      <EmptyState
        icon={Wallet}
        title="See what you own"
        body="Connect your wallet to see your tokenized stocks, with value and profit from CoinGecko."
        action={<ConnectWalletButton variant="connect" />}
      />
    )
  }

  const signedMoney = (usd: number) => money.format(usd, { signed: true })
  const pnl = data?.pnlAvailable ? pnlLabel(data.unrealizedPnlUsd, pnlPctOfCost(data.stocksValueUsd, data.unrealizedPnlUsd), signedMoney) : null
  const pnlTone: BadgeTone = (data?.unrealizedPnlUsd ?? 0) < 0 ? 'loss' : 'gain'

  function details(holding: Holding) {
    const rwaId = rwaIdForMint(holding.mint, catalog, collection.items)
    setSelectedMint(null)
    router.push(rwaId ? (`/stock/${rwaId}` as Href) : (`/token/${holding.mint}` as Href))
  }

  return (
    <View style={{ gap: space.l }}>
      {devnet ? <Notice tone="info">Holdings are read from Solana mainnet for this address.</Notice> : null}

      {query.isPending ? (
        <SkeletonList rows={4} label="Loading holdings" />
      ) : query.error || !data ? (
        <View style={{ gap: space.m }}>
          <Notice tone="error" title="Couldn't load your holdings">{query.error?.message ?? 'Portfolio data unavailable.'}</Notice>
          <Button variant="secondary" title="Retry" onPress={() => { void query.refetch() }} />
        </View>
      ) : (
        <>
          <View style={{ gap: space.xs }}>
            <Label muted>{walletDisplayName(address, skrName) + "'s tokenized stocks"}</Label>
            <PriceText value={data.stocksValueUsd} size="display" countUp format={(v) => money.format(v)} />
            {pnl ? <View style={{ flexDirection: 'row' }}><Badge tone={pnlTone}>{`${pnl} unrealized`}</Badge></View> : null}
            <Caption muted tabular>{`Cash & crypto ${money.format(data.otherValueUsd)}`}</Caption>
          </View>

          {stocks.length === 0 ? (
            <EmptyState
              icon={ScanLine}
              title="No tokenized stocks yet"
              body="Spot a brand to find its stock."
              action={<Button title="Open camera" icon={ScanLine} onPress={() => router.navigate('/spot')} />}
            />
          ) : (
            <Card>
              {stocks.map((holding) => (
                <ListRow
                  key={holding.mint}
                  left={<TokenLogo uri={holding.image} label={holding.symbol} />}
                  title={holding.symbol}
                  subtitle={`${holding.balance === null ? '—' : formatTokenAmount(holding.balance)}${holding.avgBuyPriceUsd === null ? '' : ` · avg ${money.format(holding.avgBuyPriceUsd)}`}`}
                  right={<BodyStrong tabular>{money.format(holding.valueUsd)}</BodyStrong>}
                  rightSub={
                    <View style={{ flexDirection: 'row', gap: space.xs, alignItems: 'center' }}>
                      {holding.thinExit ? <Badge tone="warn">Thin exit</Badge> : null}
                      {holding.unrealizedPnlPct !== null ? <ChangePill value={holding.unrealizedPnlPct} size="sm" /> : null}
                    </View>
                  }
                  onPress={() => setSelectedMint(holding.mint)}
                  accessibilityLabel={`${holding.symbol}, worth ${money.format(holding.valueUsd)}. Open details.`}
                />
              ))}
            </Card>
          )}

          {other.length > 0 ? (
            <Disclosure title={`Cash & crypto · ${other.length}`}>
              {other.map((holding) => (
                <ListRow
                  key={holding.mint}
                  left={<TokenLogo uri={holding.image} label={holding.symbol} size={32} />}
                  title={holding.symbol}
                  subtitle={holding.balance === null ? undefined : formatTokenAmount(holding.balance)}
                  right={<BodyStrong tabular>{money.format(holding.valueUsd)}</BodyStrong>}
                />
              ))}
            </Disclosure>
          ) : null}

          <Attribution kind="onchain" />
        </>
      )}

      <Sheet visible={selected !== null} onClose={() => setSelectedMint(null)} title={selected?.symbol}>
        {selected ? (
          <>
            <StatGrid>
              <StatTile label="Value" value={money.format(selected.valueUsd)} />
              <StatTile label="Balance" value={selected.balance === null ? '—' : formatTokenAmount(selected.balance)} />
              <StatTile label="Avg buy" value={money.format(selected.avgBuyPriceUsd)} />
              <StatTile
                label="Unrealized"
                value={selected.unrealizedPnlUsd === null ? '—' : signedMoney(selected.unrealizedPnlUsd)}
                tone={selected.unrealizedPnlUsd === null ? undefined : selected.unrealizedPnlUsd < 0 ? 'loss' : 'gain'}
              />
              <StatTile
                label="Realized"
                value={selected.realizedPnlUsd === null ? '—' : signedMoney(selected.realizedPnlUsd)}
                tone={selected.realizedPnlUsd === null ? undefined : selected.realizedPnlUsd < 0 ? 'loss' : 'gain'}
              />
              <StatTile label="Exit liquidity" value={money.format(selected.exitLiquidityUsd, { compact: true })} />
            </StatGrid>
            {selected.thinExit ? (
              <Notice tone="warn">{`Selling all at once may move the price: the pools hold ${money.format(selected.exitLiquidityUsd, { compact: true })}.`}</Notice>
            ) : null}
            <Button
              title="Sell"
              onPress={() => {
                setSelectedMint(null)
                router.push(tradeHref({ mint: selected.mint, symbol: selected.symbol, name: selected.name, side: 'sell' }))
              }}
            />
            <Button
              variant="secondary"
              title="Buy more"
              onPress={() => {
                setSelectedMint(null)
                router.push(tradeHref({ mint: selected.mint, symbol: selected.symbol, name: selected.name }))
              }}
            />
            <Button variant="ghost" title="Details" onPress={() => details(selected)} />
            <Attribution kind="onchain" />
          </>
        ) : null}
      </Sheet>
    </View>
  )
}
