import { useRouter } from 'expo-router'
import { ArrowDownRight, ArrowUpRight, Check, ExternalLink } from 'lucide-react-native'
import { useState } from 'react'
import { Linking, Text, View } from 'react-native'
import {
  Attribution, Body, BodyStrong, Button, Caption, Card, ChangePill, CopyField, Disclosure, DistributionBar, H2, Label,
  LiquidityBar, ListRow, Notice, PressureBar, Segmented, Skeleton, Sparkline, StatGrid, StatTile, Title, TokenLogo, VerdictChip,
  shortAddress,
} from '@/components/ui'
import { tabular, useTheme } from '@/constants/spotted-theme'
import { useMoney } from '@/features/currency/currency'
import { useIssuer, useTokenActivity, useTokenHolders } from '@/features/data/queries'
import { useNow } from '@/features/market/use-now'
import type { FairPrice, StockVersion, TokenDetail } from '@/services/market-api'
import { authorityLabel, fairSentence, fairStrip, perpSourcesLine, sampleLimited, timeAgo } from './stock-math'

const HOUR = 3_600_000

/** Fair price check: the Solana price against the perp index and the all-chain tokenized market. */
export function FairPriceCard({ version, fair, marketOpen }: { version: StockVersion; fair: FairPrice; marketOpen: boolean }) {
  const money = useMoney()
  const { colors, space } = useTheme()
  const now = useNow()
  const rows = [
    { key: 'solana', label: `On Solana · ${version.symbol}`, value: version.priceUsd, source: 'GeckoTerminal' },
    { key: 'perp', label: 'Perp index (median)', value: fair.perpIndex, source: perpSourcesLine(fair.sources) },
    { key: 'market', label: 'Tokenized market · all chains', value: fair.tokenizedMarket, source: 'CoinGecko' },
  ]
  const strip = fairStrip(rows.map((r) => ({ key: r.key, value: r.value })))
  const sentence = fairSentence(version.symbol, version.premiumPct, fair.referenceKind)
  const dot: Record<string, string> = { solana: colors.accent, perp: colors.text, market: colors.muted }

  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.s, flexWrap: 'wrap' }}>
        <H2>Fair price check</H2>
        <VerdictChip verdict={version.verdict} premiumPct={version.premiumPct} />
      </View>
      <View style={{ gap: space.m }}>
        {rows.map((row) => (
          <View key={row.key} style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: dot[row.key] }} />
            <View style={{ flex: 1 }}>
              <Body numberOfLines={1}>{row.label}</Body>
              <Caption muted>{row.source}</Caption>
            </View>
            <BodyStrong tabular>{row.value === null ? '—' : money.format(row.value)}</BodyStrong>
          </View>
        ))}
      </View>
      {strip ? <RangeStrip strip={strip} colors={dot} /> : null}
      {sentence ? <Body>{sentence}</Body> : null}
      {!marketOpen ? <Notice tone="info">NYSE is closed. Tokenized prices can drift from the last close until it reopens.</Notice> : null}
      {fair.sources.length > 0 ? (
        <Disclosure title={`Sources · ${fair.sources.length}`}>
          {fair.sources.map((s) => (
            <View key={s.exchange + s.symbol} style={{ gap: 2 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.s }}>
                <BodyStrong numberOfLines={1} style={{ flex: 1 }}>{s.exchange} · {s.symbol}</BodyStrong>
                <Body tabular>{money.format(s.index)}</Body>
              </View>
              <Caption muted tabular>
                {`OI ${money.format(s.openInterestUsd, { compact: true })} · funding ${s.fundingRate === null ? '—' : s.fundingRate.toFixed(3) + '%'} · updated ${s.lastTradedAt ? timeAgo(Date.parse(s.lastTradedAt), now) : '—'}`}
              </Caption>
            </View>
          ))}
        </Disclosure>
      ) : null}
      <Attribution kind="market" />
    </Card>
  )
}

function RangeStrip({ strip, colors }: { strip: NonNullable<ReturnType<typeof fairStrip>>; colors: Record<string, string> }) {
  const theme = useTheme()
  const money = useMoney()
  const [width, setWidth] = useState(0)
  return (
    <View accessible={false} style={{ gap: theme.space.xs }}>
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ height: 18, justifyContent: 'center' }}>
        <View style={{ height: 2, backgroundColor: theme.colors.hairline, borderRadius: 1 }} />
        {width > 0 ? strip.points.map((p) => (
          <View
            key={p.key}
            style={{
              position: 'absolute', left: p.position * width - 7, width: 14, height: 14, borderRadius: 7,
              backgroundColor: colors[p.key], borderWidth: 2, borderColor: theme.colors.surface,
            }}
          />
        )) : null}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Caption muted tabular>{money.format(strip.min)}</Caption>
        <Caption muted tabular>{money.format(strip.max)}</Caption>
      </View>
    </View>
  )
}

/** Best way to own on Solana: the top-ranked version and why. */
export function BestWayCard({ version, reasons }: { version: StockVersion; reasons: string[] }) {
  const { colors, space } = useTheme()
  return (
    <Card>
      <H2>Best way to own on Solana</H2>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
        <TokenLogo uri={version.image} label={version.symbol} size={40} />
        <Title style={{ flex: 1 }}>{version.issuer ? `${version.symbol} by ${version.issuer}` : version.symbol}</Title>
      </View>
      <View style={{ gap: space.s }}>
        {reasons.map((reason) => (
          <View key={reason} style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
            <Check size={16} color={colors.gain} strokeWidth={2.6} />
            <Body style={{ flex: 1 }}>{reason}</Body>
          </View>
        ))}
      </View>
      <Caption muted>Ranked by pool liquidity, price vs the perp index and GT Score. Not financial advice.</Caption>
      <Attribution kind="onchain" />
      <Attribution kind="market" />
    </Card>
  )
}

/** Every tokenized version: Solana ones with price, verdict, liquidity and GT Score; other chains folded away. */
export function VersionsCard({ versions }: { versions: StockVersion[] }) {
  const router = useRouter()
  const money = useMoney()
  const { space } = useTheme()
  const solana = versions.filter((v) => v.solanaMint).sort((a, b) => (b.liquidityUsd ?? 0) - (a.liquidityUsd ?? 0))
  const other = versions.filter((v) => !v.solanaMint)
  const maxLiquidity = Math.max(0, ...solana.map((v) => v.liquidityUsd ?? 0))
  return (
    <Card>
      <H2>All versions</H2>
      {solana.length === 0 ? <Caption muted>No version of this stock trades on Solana yet.</Caption> : null}
      {solana.map((v) => (
        <View key={v.tokenId} style={{ gap: space.xs }}>
          <ListRow
            left={<TokenLogo uri={v.image} label={v.symbol} size={36} />}
            title={v.symbol}
            subtitle={[v.issuer, v.gtScore === null ? null : `GT ${Math.round(v.gtScore)}`].filter(Boolean).join(' · ')}
            right={money.format(v.priceUsd)}
            rightSub={<VerdictChip verdict={v.verdict} premiumPct={v.premiumPct} compact />}
            onPress={() => router.push({ pathname: '/token/[mint]', params: { mint: v.solanaMint! } })}
            chevron
          />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
            <View style={{ flex: 1 }}><LiquidityBar value={v.liquidityUsd} max={maxLiquidity} /></View>
            <Caption muted tabular>{money.format(v.liquidityUsd, { compact: true })}</Caption>
          </View>
        </View>
      ))}
      {other.length > 0 ? (
        <Disclosure title={`On other chains · ${other.length}`}>
          {other.map((v) => (
            <ListRow
              key={v.tokenId}
              left={<TokenLogo uri={v.image} label={v.symbol} size={32} />}
              title={v.symbol}
              subtitle={v.issuer ?? v.name}
              right={money.format(v.priceUsd)}
            />
          ))}
          <Attribution kind="market" />
        </Disclosure>
      ) : null}
      {solana.length > 0 ? <Attribution kind="onchain" /> : null}
    </Card>
  )
}

/** Buy/sell pressure and the latest trades from GeckoTerminal. */
export function ActivityCard({ mint }: { mint: string }) {
  const money = useMoney()
  const { colors, space } = useTheme()
  const activity = useTokenActivity(mint)
  const [window, setWindow] = useState<'h1' | 'h24'>('h24')
  const now = useNow()
  const data = activity.data
  const stats = data?.[window]
  const limited = data ? sampleLimited(data.oldestTs, window === 'h1' ? HOUR : 24 * HOUR, now) : false
  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <H2>Activity</H2>
        <View style={{ width: 140 }}>
          <Segmented label="Activity window" size="sm" value={window} onChange={setWindow} options={[{ value: 'h1', label: '1h' }, { value: 'h24', label: '24h' }]} />
        </View>
      </View>
      {activity.isPending ? (
        <View style={{ gap: space.m }}>
          <Skeleton.Line height={8} />
          <Skeleton.Block height={132} />
          <Skeleton.Block height={240} />
        </View>
      ) : !data || !stats ? (
        <Caption muted>{activity.error?.message ?? 'No recent trades.'}</Caption>
      ) : (
        <>
          <PressureBar buys={stats.buyUsd} sells={stats.sellUsd} />
          <StatGrid>
            <StatTile label="Buys" value={stats.buys.toLocaleString('en-US')} />
            <StatTile label="Sells" value={stats.sells.toLocaleString('en-US')} />
            <StatTile label="Unique wallets" value={stats.uniqueWallets.toLocaleString('en-US')} />
            <StatTile label="Volume" value={money.format(stats.buyUsd + stats.sellUsd, { compact: true })} />
          </StatGrid>
          {limited ? <Caption muted>{`Based on the last ${data.sampleSize} trades.`}</Caption> : null}
          {data.trades.slice(0, 8).map((t, i) => {
            const buy = t.kind === 'buy'
            const Icon = buy ? ArrowUpRight : ArrowDownRight
            const url = t.txHash ? `https://solscan.io/tx/${t.txHash}` : null
            return (
              <ListRow
                key={(t.txHash ?? '') + i}
                left={<Icon size={20} color={buy ? colors.gain : colors.loss} />}
                title={`${buy ? 'Bought' : 'Sold'} ${money.format(t.usd, { cents: true })}`}
                subtitle={`${t.wallet} · ${timeAgo(t.ts, now)}`}
                onPress={url ? () => { void Linking.openURL(url).catch(() => undefined) } : undefined}
              />
            )
          })}
        </>
      )}
      <Attribution kind="onchain" />
    </Card>
  )
}

/** Holder count, 30-day change and how concentrated the supply is. */
export function HoldersCard({ mint }: { mint: string }) {
  const { space } = useTheme()
  const holders = useTokenHolders(mint)
  const data = holders.data
  const [width, setWidth] = useState(0)
  const series = data?.series.map(([, count]) => count) ?? []
  const top10 = data?.distribution?.top10
  return (
    <Card>
      <H2>Holders</H2>
      {holders.isPending ? (
        <View style={{ gap: space.m }}>
          <Skeleton.Line width="40%" height={28} />
          <Skeleton.Block height={40} />
          <Skeleton.Line height={10} />
        </View>
      ) : !data ? (
        <Caption muted>{holders.error?.message ?? 'Holder data unavailable.'}</Caption>
      ) : (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, flexWrap: 'wrap' }}>
            <H2 tabular>{data.count === null ? '—' : data.count.toLocaleString('en-US')}</H2>
            {data.change30d !== null ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
                <ChangePill value={data.changePct30d} size="sm" />
                <Caption muted tabular>{`${data.change30d >= 0 ? '+' : '−'}${Math.abs(data.change30d).toLocaleString('en-US')} in 30 days`}</Caption>
              </View>
            ) : null}
          </View>
          <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
            {width > 0 ? <Sparkline points={series} width={width} height={40} /> : null}
          </View>
          {data.distribution ? <DistributionBar {...data.distribution} /> : null}
          {typeof top10 === 'number' ? (
            <Caption muted>{`Top 10 wallets hold ${top10.toFixed(1)}% of supply. Issuers and exchanges often hold large shares of tokenized stocks.`}</Caption>
          ) : null}
        </>
      )}
      <Attribution kind="onchain" />
    </Card>
  )
}

const SCORE_ROWS = [
  { key: 'pool', label: 'Pool' },
  { key: 'transaction', label: 'Transactions' },
  { key: 'creation', label: 'Creation' },
  { key: 'info', label: 'Info' },
  { key: 'holders', label: 'Holders' },
] as const

/** GT Score breakdown, authorities and the mint. */
export function AboutCard({ mint, token, loading }: { mint: string; token: TokenDetail | undefined; loading: boolean }) {
  const { colors, radius, space } = useTheme()
  const details = token?.gtScoreDetails
  return (
    <Card>
      <H2>About this token</H2>
      {loading ? (
        <View style={{ gap: space.m }}>
          <Skeleton.Line width="30%" height={24} />
          <Skeleton.Block height={120} />
        </View>
      ) : (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.s }}>
            <Label muted>GT Score</Label>
            <Title tabular>{token?.gtScore == null ? '—' : String(Math.round(token.gtScore))}</Title>
          </View>
          {details ? (
            <View style={{ gap: space.s }}>
              {SCORE_ROWS.map((row) => {
                const value = details[row.key]
                return (
                  <View key={row.key} style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
                    <Caption muted style={{ width: 96 }}>{row.label}</Caption>
                    <View style={{ flex: 1, height: 4, borderRadius: radius.pill, backgroundColor: colors.elevated, overflow: 'hidden' }}>
                      <View style={{ width: `${Math.max(0, Math.min(100, value ?? 0))}%`, height: 4, backgroundColor: colors.accent }} />
                    </View>
                    <Text maxFontSizeMultiplier={1.3} style={[tabular, { width: 32, textAlign: 'right', color: colors.muted }]}>{value === null ? '—' : Math.round(value)}</Text>
                  </View>
                )
              })}
            </View>
          ) : null}
          <View style={{ gap: space.xs }}>
            <Body>{`Mint authority: ${authorityLabel(token?.mintAuthority)}`}</Body>
            <Body>{`Freeze authority: ${authorityLabel(token?.freezeAuthority)}`}</Body>
          </View>
          <Caption muted>Regulated tokenized stocks let the issuer mint, redeem and freeze tokens for compliance.</Caption>
        </>
      )}
      <CopyField label="Solana mint" value={mint} display={shortAddress(mint)} />
      <Button variant="ghost" size="md" icon={ExternalLink} title="View on Solscan" onPress={() => { void Linking.openURL(`https://solscan.io/token/${mint}`).catch(() => undefined) }} />
      <Attribution kind="onchain" />
    </Card>
  )
}

/** Issuer profile; hidden when CoinGecko has none. */
export function IssuerCard({ name }: { name: string }) {
  const { space } = useTheme()
  const issuer = useIssuer(name)
  if (issuer.isPending) return <Skeleton.Block height={96} />
  if (!issuer.data) return null
  const data = issuer.data
  return (
    <Card>
      <Label muted>Issuer</Label>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
        {data.image ? <TokenLogo uri={data.image} label={data.name} size={40} /> : null}
        <View style={{ flex: 1 }}>
          <Title>{data.name}</Title>
          {data.tokenCount !== null ? <Caption muted>{`Issues ${data.tokenCount} tokenized assets on CoinGecko`}</Caption> : null}
        </View>
      </View>
      <Attribution kind="market" />
    </Card>
  )
}
