import { type Href, useRouter } from 'expo-router'
import { ArrowRight, RotateCcw, Search, ShoppingBag } from 'lucide-react-native'
import { useEffect, useRef, useState } from 'react'
import { ScrollView, Text, useWindowDimensions, View } from 'react-native'
import {
  Attribution, Badge, Body, BodyStrong, Button, Caption, ChangePill, H1, Label, MarketStatusPill, Notice, PressableScale,
  PriceText, Sheet, Skeleton, Sparkline, TokenLogo, VerdictChip,
} from '@/components/ui'
import { useTheme } from '@/constants/spotted-theme'
import { useCollection } from '@/features/collection/collection-provider'
import { addScanIfNew } from '@/features/collection/scan-dedupe'
import { useMoney } from '@/features/currency/currency'
import { useStock, useToken, useTokenOhlcv } from '@/features/data/queries'
import { ShareSpotControl } from '@/features/share/share-card'
import { recommend } from '@/features/stock/recommend'
import { tradeHref } from '@/features/trade/trade-params'
import type { StockHit } from '@/services/market-api'
import type { VisionResult } from '@/services/vision-api'
import { confidenceMeta } from './spot-logic'

export type SheetContent = { kind: 'result'; result: VisionResult } | { kind: 'error'; message: string; retry?: () => void }

const TIPS = ['Fill the frame with the logo', 'Use good light', 'One product at a time']

/** The Spot result: what we saw, the best Solana version, and what to do next. */
export function ResultSheet({ content, onClose, saveScan = true }: { content: SheetContent | null; onClose: () => void; saveScan?: boolean }) {
  const { height } = useWindowDimensions()
  const initialStock = content?.kind === 'result' && content.result.match?.type === 'stock' ? content.result.match.id : null
  const [stockId, setStockId] = useState<string | null>(initialStock)
  const [shownFor, setShownFor] = useState(content)
  // A new scan resets the selected stock (state adjusted during render).
  if (shownFor !== content) {
    setShownFor(content)
    setStockId(initialStock)
  }

  return (
    <Sheet visible={content !== null} onClose={onClose}>
      <ScrollView style={{ maxHeight: height * 0.78 }} contentContainerStyle={{ gap: 16 }} showsVerticalScrollIndicator={false}>
        {content?.kind === 'error' ? <ErrorContent message={content.message} retry={content.retry} onClose={onClose} /> : null}
        {content?.kind === 'result' ? (
          stockId ? (
            <StockContent
              key={stockId}
              stockId={stockId}
              result={content.result}
              original={stockId === initialStock}
              saveScan={saveScan}
              onPick={setStockId}
              onClose={onClose}
            />
          ) : content.result.match?.type === 'coin' ? (
            <CoinContent result={content.result} onClose={onClose} />
          ) : (
            <NoMatch onClose={onClose} />
          )
        ) : null}
      </ScrollView>
    </Sheet>
  )
}

function StockContent({ stockId, result, original, saveScan, onPick, onClose }: {
  stockId: string
  result: VisionResult
  original: boolean
  saveScan: boolean
  onPick: (id: string) => void
  onClose: () => void
}) {
  const router = useRouter()
  const money = useMoney()
  const { space } = useTheme()
  const collection = useCollection()
  const stock = useStock(stockId)
  const data = stock.data
  const best = data ? recommend(data.versions, data.fair.referenceKind).best?.version ?? null : null
  const mint = best?.solanaMint ?? null
  const week = useTokenOhlcv(mint, '1W')
  const saved = useRef(false)

  // Add to the Collection once, when the sheet first shows a buyable stock.
  useEffect(() => {
    if (!saveScan || saved.current || !collection.ready || !data || !best?.solanaMint) return
    saved.current = true
    addScanIfNew(collection, {
      kind: 'scan', symbol: best.symbol, name: best.name, mint: best.solanaMint, rwaId: best.rwaId,
      company: data.company, ticker: data.ticker, issuer: best.issuer ?? undefined, priceUsd: best.priceUsd,
    })
  }, [collection, data, best, saveScan])

  const hit = result.match?.type === 'stock' && result.match.id === stockId ? result.match : result.alternatives.find((a) => a.id === stockId)
  const company = data?.company ?? hit?.company ?? ''
  const ticker = data?.ticker ?? hit?.ticker ?? ''
  const brand = original ? result.identification.brand ?? company : company
  const confidence = confidenceMeta(result.identification.confidence)
  const alternatives = [result.match, ...result.alternatives]
    .filter((a): a is StockHit & { type: 'stock' } => !!a && a.type === 'stock' && a.id !== stockId)
    .filter((a, i, all) => all.findIndex((b) => b.id === a.id) === i)
    .slice(0, 3)

  function go(href: Href) {
    onClose()
    router.push(href)
  }

  return (
    <>
      <View style={{ flexDirection: 'row', gap: space.m, alignItems: 'flex-start' }}>
        <View style={{ flex: 1, gap: space.s }}>
          <Label muted>WE SPOTTED</Label>
          <H1 numberOfLines={2}>{brand}</H1>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
            {company ? <Badge tone="accent">{ticker ? `${company} · ${ticker}` : company}</Badge> : null}
            {original ? <Badge tone={confidence.tone}>{confidence.label}</Badge> : null}
          </View>
        </View>
        {best ? <TokenLogo uri={best.image} label={best.symbol} size={48} /> : stock.isPending ? <Skeleton.Circle size={48} /> : null}
        {company && (best || ticker) ? <ShareSpotControl icon data={{
          company, symbol: best?.symbol ?? ticker, image: best?.image, onSolana: !!best?.solanaMint,
          status: { kind: 'fresh', verdict: best?.verdict },
        }} /> : null}
      </View>

      {stock.isPending ? (
        <View style={{ gap: space.s }}>
          <Skeleton.Line width="45%" height={32} />
          <Skeleton.Line width="70%" />
          <Skeleton.Block height={40} />
        </View>
      ) : stock.isError ? (
        <Notice tone="error">{stock.error.message}</Notice>
      ) : best?.solanaMint ? (
        <>
          <View style={{ gap: space.s }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, flexWrap: 'wrap' }}>
              <PriceText value={best.priceUsd} size="h1" format={(v) => money.format(v)} />
              <ChangePill value={best.change24h} suffix="24h" />
            </View>
            <View style={{ flexDirection: 'row', gap: space.s, flexWrap: 'wrap' }}>
              <VerdictChip verdict={best.verdict} premiumPct={best.premiumPct} />
              <MarketStatusPill />
            </View>
            <WeekSparkline closes={week.data?.candles.map((c) => c.c)} loading={week.isPending} />
          </View>
          <Body>
            Best way to own: <Text style={{ fontWeight: '700' }}>{best.symbol}</Text>
            {best.issuer ? ` by ${best.issuer}` : ''} · {money.format(best.liquidityUsd, { compact: true })} liquidity
          </Body>
          <Button
            title="Buy $5"
            icon={ShoppingBag}
            onPress={() => go(tradeHref({
              mint: best.solanaMint!, symbol: best.symbol, name: best.name, issuer: best.issuer ?? undefined, rwaId: best.rwaId,
              referencePriceUsd: data?.referencePrice ?? undefined, usd: 5,
            }))}
          />
          <Button title="See details" variant="secondary" icon={ArrowRight} onPress={() => go({ pathname: '/stock/[id]', params: { id: stockId } })} />
        </>
      ) : (
        <>
          <Notice tone="info">{`Not on Solana yet. ${company || 'This company'} trades as tokenized stock on other chains.`}</Notice>
          <Button title="See details" variant="secondary" icon={ArrowRight} onPress={() => go({ pathname: '/stock/[id]', params: { id: stockId } })} />
        </>
      )}

      <View style={{ gap: space.s }}>
        <Caption muted>Not it?</Caption>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
          {alternatives.map((a) => <Chip key={a.id} label={`${a.company} · ${a.ticker}`} onPress={() => onPick(a.id)} />)}
          <Chip label="Search" icon onPress={() => go('/search')} />
        </View>
      </View>
      <Attribution kind="market" />
      <Attribution kind="onchain" />
    </>
  )
}

function WeekSparkline({ closes, loading }: { closes: number[] | undefined; loading: boolean }) {
  const { width } = useWindowDimensions()
  const { space } = useTheme()
  const w = width - space.l * 2
  if (loading) return <Skeleton.Block height={40} />
  if (!closes || closes.length < 2) return null
  return (
    <View accessible accessibilityLabel="Price over the last 7 days" style={{ gap: 2 }}>
      <Sparkline points={closes} width={w} height={40} />
      <Caption muted>7 days</Caption>
    </View>
  )
}

function CoinContent({ result, onClose }: { result: VisionResult; onClose: () => void }) {
  const router = useRouter()
  const money = useMoney()
  const { space } = useTheme()
  const match = result.match?.type === 'coin' ? result.match : null
  const token = useToken(match?.solanaMint)
  const week = useTokenOhlcv(match?.solanaMint, '1W')
  if (!match) return null
  const confidence = confidenceMeta(result.identification.confidence)
  return (
    <>
      <View style={{ flexDirection: 'row', gap: space.m }}>
        <View style={{ flex: 1, gap: space.s }}>
          <Label muted>WE SPOTTED</Label>
          <H1 numberOfLines={2}>{match.name}</H1>
          <View style={{ flexDirection: 'row', gap: space.s }}>
            <Badge tone="accent">{match.symbol.toUpperCase()}</Badge>
            <Badge tone={confidence.tone}>{confidence.label}</Badge>
          </View>
        </View>
        {token.data ? <TokenLogo uri={token.data.image} label={match.symbol} size={48} /> : null}
        <ShareSpotControl icon data={{ company: match.name, symbol: match.symbol, image: token.data?.image, onSolana: !!match.solanaMint }} />
      </View>
      {match.solanaMint ? (
        <>
          {token.isPending ? <Skeleton.Line width="45%" height={32} /> : token.data ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
              <PriceText value={token.data.priceUsd} size="h1" format={(v) => money.format(v)} />
              <ChangePill value={token.data.change24h} suffix="24h" />
            </View>
          ) : null}
          <WeekSparkline closes={week.data?.candles.map((c) => c.c)} loading={week.isPending} />
          <Button
            title="See details"
            icon={ArrowRight}
            onPress={() => { onClose(); router.push({ pathname: '/token/[mint]', params: { mint: match.solanaMint! } }) }}
          />
        </>
      ) : (
        <Notice tone="info">CoinGecko lists this asset without a Solana mint.</Notice>
      )}
      <Attribution kind="market" />
      <Attribution kind="onchain" />
    </>
  )
}

function NoMatch({ onClose }: { onClose: () => void }) {
  const router = useRouter()
  const { space } = useTheme()
  return (
    <>
      <H1>Couldn’t recognise a brand</H1>
      <View style={{ gap: space.s }}>
        {TIPS.map((tip) => <Body key={tip} muted>{'•  ' + tip}</Body>)}
      </View>
      <Button title="Try again" icon={RotateCcw} onPress={onClose} />
      <Button title="Search instead" variant="secondary" icon={Search} onPress={() => { onClose(); router.push('/search') }} />
    </>
  )
}

function ErrorContent({ message, retry, onClose }: { message: string; retry?: () => void; onClose: () => void }) {
  const router = useRouter()
  return (
    <>
      <BodyStrong>{message}</BodyStrong>
      <Button title="Try again" icon={RotateCcw} onPress={retry ?? onClose} />
      <Button title="Search instead" variant="secondary" icon={Search} onPress={() => { onClose(); router.push('/search') }} />
    </>
  )
}

function Chip({ label, onPress, icon = false }: { label: string; onPress: () => void; icon?: boolean }) {
  const { colors, radius, space, type } = useTheme()
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{
        flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 40, paddingHorizontal: space.m,
        borderRadius: radius.pill, backgroundColor: colors.elevated, borderWidth: 1, borderColor: colors.hairline,
      }}
    >
      {icon ? <Search size={14} color={colors.muted} /> : null}
      <Text maxFontSizeMultiplier={1.3} numberOfLines={1} style={[type.caption, { color: colors.text }]}>{label}</Text>
    </PressableScale>
  )
}
