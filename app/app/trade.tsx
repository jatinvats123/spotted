import AsyncStorage from '@react-native-async-storage/async-storage'
import { getAddMemoInstruction } from '@solana-program/memo'
import { getBase64Decoder, getBase64Encoder } from '@solana/kit'
import { useQuery } from '@tanstack/react-query'
import * as Haptics from 'expo-haptics'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { CircleCheck, ExternalLink, LayoutGrid, ShoppingBag, Wallet } from 'lucide-react-native'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Linking, TextInput, View } from 'react-native'
import {
  AppHeader, Attribution, Badge, Body, BodyStrong, Button, Caption, Card, CopyField, Disclosure, H1, Label, Notice, Screen,
  Segmented, Skeleton, Title,
} from '@/components/ui'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { useTheme } from '@/constants/spotted-theme'
import { useCollection } from '@/features/collection/collection-provider'
import { useNetwork } from '@/features/network/use-network'
import { useSeekerStatus } from '@/features/seeker/use-seeker-status'
import { baseUnitsToNumber, formatTokenAmount, premiumPct } from '@/features/trade/amounts'
import { waitForConfirmation } from '@/features/trade/confirm'
import { buildPaperSpotMemo, PaperSpot } from '@/features/trade/memo'
import { PAY_TOKENS, PayToken, SOL_FEE_RESERVE, USD_PRESETS } from '@/features/trade/tokens'
import { parseTradeParams, TradeParams } from '@/features/trade/trade-params'
import { checkQuote, walletErrorMessage } from '@/features/trade/trade-safety'
import { usePayBalances } from '@/features/trade/use-pay-balances'
import { executeSwap, getSwapQuote, SwapQuote } from '@/services/trade-api'

const NOTICE_KEY = 'spotted:trade-notice-ack:v1'
const SLIPPAGE_OPTIONS = [
  { value: 50, label: '0.5%' },
  { value: 100, label: '1%' },
  { value: 200, label: '2%' },
] as const
const usdFormat = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
const priceFormat = (value: number) => usdFormat.format(value)

type Stage = 'idle' | 'quoting' | 'signing' | 'sending' | 'confirming'
type Receipt =
  | { kind: 'buy'; signature: string; outAmount: number; symbol: string; usd: number }
  | { kind: 'paper'; spot: PaperSpot; explorerUrl: string }

const stageLabel: Record<Stage, string> = {
  idle: '',
  quoting: 'Getting a final price…',
  signing: 'Approve in your wallet…',
  sending: 'Sending your order…',
  confirming: 'Confirming on Solana…',
}

function useDebounced<T>(value: T, ms: number) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), ms)
    return () => clearTimeout(timer)
  }, [value, ms])
  return debounced
}

function QuoteRow({ label, value, emphasis }: { label: string; value: string; emphasis?: boolean }) {
  const { space } = useTheme()
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: space.l, minHeight: 28 }}>
      <Body muted style={{ flexShrink: 1 }}>{label}</Body>
      {emphasis
        ? <Title tabular style={{ textAlign: 'right', flexShrink: 1 }}>{value}</Title>
        : <BodyStrong tabular style={{ textAlign: 'right', flexShrink: 1 }}>{value}</BodyStrong>}
    </View>
  )
}

export default function TradeScreen() {
  const router = useRouter()
  const params = parseTradeParams(useLocalSearchParams())
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'))

  if (!params) {
    return (
      <Screen header={<AppHeader back onBack={back} />}>
        <Notice tone="error" title="This token can't be bought from here.">
          The link is missing a valid Solana token. Go back and pick a version to buy.
        </Notice>
      </Screen>
    )
  }
  return <TradeForm params={params} onBack={back} />
}

function TradeForm({ params, onBack }: { params: TradeParams; onBack: () => void }) {
  const { colors, radius, space, type } = useTheme()
  const router = useRouter()
  const collection = useCollection()
  const wallet = useSeekerWallet()
  const network = useNetwork()
  const devnet = wallet.chain === 'solana:devnet'
  const owner = wallet.account?.address

  const [usdText, setUsdText] = useState(() => (params.usd ? String(params.usd) : '5'))
  const [payWith, setPayWith] = useState<PayToken['symbol']>('USDC')
  const [slippageBps, setSlippageBps] = useState<number>(50)
  const [stage, setStage] = useState<Stage>('idle')
  const [failure, setFailure] = useState<string>()
  const [receipt, setReceipt] = useState<Receipt>()
  const [noticeAck, setNoticeAck] = useState<boolean>()

  // Seeker perk: Genesis Token holders pay with SKR by default (until they pick something else).
  const seeker = useSeekerStatus(owner)
  const payPicked = useRef(false)
  useEffect(() => {
    if (seeker.data?.isGenesisHolder && !payPicked.current) setPayWith('SKR')
  }, [seeker.data?.isGenesisHolder])

  useEffect(() => {
    AsyncStorage.getItem(NOTICE_KEY).then((value) => setNoticeAck(value === '1')).catch(() => setNoticeAck(false))
  }, [])

  const usdValue = Number(usdText.replace(',', '.'))
  const usdValid = Number.isFinite(usdValue) && usdValue >= 1 && usdValue <= 500
  const usd = useDebounced(usdValid ? Math.round(usdValue * 100) / 100 : null, 400)
  const pay = PAY_TOKENS.find((token) => token.symbol === payWith)!
  const busy = stage !== 'idle'
  const taker = !devnet && owner ? owner : undefined

  const quote = useQuery({
    queryKey: ['swap-quote', pay.mint, params.mint, usd, slippageBps, taker],
    enabled: usd !== null && !receipt,
    refetchInterval: busy || receipt ? false : 15_000,
    retry: 1,
    queryFn: ({ signal }) => getSwapQuote({ inputMint: pay.mint, outputMint: params.mint, usd: usd!, slippageBps, taker }, signal),
  })
  const balances = usePayBalances(!devnet ? owner : undefined)

  const data = quote.data
  const reference = params.referencePriceUsd ?? data?.pricing.outputPriceUsd ?? null
  const referenceLabel = params.referencePriceUsd ? 'CoinGecko reference' : 'GeckoTerminal price'
  const premium = premiumPct(data?.pricing.executionPriceUsd ?? null, reference)
  const check = data ? checkQuote(data, premium) : null
  const balance = balances.data?.[pay.symbol]
  const spend = data ? baseUnitsToNumber(data.inAmount, data.inputDecimals) : null
  const short = !devnet && balance !== undefined && spend !== null &&
    balance - (pay.symbol === 'SOL' ? SOL_FEE_RESERVE : 0) < spend

  const payOptions = useMemo(() => PAY_TOKENS.map((token) => ({
    value: token.symbol,
    label: token.symbol,
    hint: !devnet && balances.data ? formatTokenAmount(balances.data[token.symbol]) : undefined,
  })), [balances.data, devnet])

  function switchNetwork(toDevnet: boolean) {
    const next = network.networks.find((choice) => (choice.id === 'solana:devnet') === toDevnet)
    if (next) {
      setFailure(undefined)
      network.setSelectedNetwork(next)
    }
  }

  async function run(action: () => Promise<void>) {
    if (busy) return
    setFailure(undefined)
    try {
      await action()
    } catch (error) {
      setFailure(walletErrorMessage(error))
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => undefined)
    } finally {
      setStage('idle')
    }
  }

  async function buy() {
    if (!owner || usd === null) return
    setStage('quoting')
    const fresh: SwapQuote = await getSwapQuote({ inputMint: pay.mint, outputMint: params.mint, usd, slippageBps, taker: owner })
    const freshCheck = checkQuote(fresh, premiumPct(fresh.pricing.executionPriceUsd, reference))
    if (freshCheck.level === 'block') throw new Error(freshCheck.messages.join(' '))
    if (!fresh.transaction || !fresh.requestId) throw new Error('This order could not be built. Try again in a moment.')

    setStage('signing')
    const signed = await wallet.signTransaction(new Uint8Array(getBase64Encoder().encode(fresh.transaction)))

    setStage('sending')
    const result = await executeSwap({
      signedTransaction: getBase64Decoder().decode(signed),
      requestId: fresh.requestId,
      lastValidBlockHeight: fresh.lastValidBlockHeight,
    })
    if (result.status !== 'success' || !result.signature) {
      throw new Error(result.error ?? 'The order did not go through. Nothing was spent. Try again.')
    }
    const outAmount = baseUnitsToNumber(result.totalOutputAmount ?? fresh.outAmount, fresh.outputDecimals)
    setReceipt({ kind: 'buy', signature: result.signature, outAmount, symbol: fresh.outputSymbol, usd })
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined)
    collection.add({
      kind: 'buy', symbol: params.symbol, name: params.name, mint: params.mint, rwaId: params.rwaId, issuer: params.issuer,
      priceUsd: outAmount > 0 ? usd / outAmount : fresh.pricing.executionPriceUsd,
      signature: result.signature, cluster: 'solana:mainnet', amount: outAmount,
    })
    void balances.refetch()
  }

  async function paperSpot() {
    if (!owner) return
    setStage('signing')
    const spot = {
      symbol: params.symbol,
      mint: params.mint,
      priceUsd: data?.pricing.executionPriceUsd ?? reference,
      unixTs: Math.floor(Date.now() / 1000),
    }
    const signature = await wallet.sendTransactions([getAddMemoInstruction({ memo: buildPaperSpotMemo(spot) })])
    setStage('confirming')
    await waitForConfirmation(wallet.client, signature)
    setReceipt({
      kind: 'paper',
      spot: { ...spot, signature, cluster: 'solana:devnet' },
      explorerUrl: network.getExplorerUrl('tx/' + signature),
    })
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined)
    // The collection tracks the token's own market price, so "since you spotted" compares like with like.
    collection.add({
      kind: 'paper', symbol: params.symbol, name: params.name, mint: params.mint, rwaId: params.rwaId, issuer: params.issuer,
      priceUsd: data?.pricing.outputPriceUsd ?? spot.priceUsd, signature, cluster: 'solana:devnet',
    })
  }

  if (receipt) {
    const explorer = receipt.kind === 'buy' ? 'https://solscan.io/tx/' + receipt.signature : receipt.explorerUrl
    return (
      <Screen
        footer={
          <>
            <Button title="See it in your Collection" icon={LayoutGrid} onPress={() => router.replace('/collection')} />
            <Button variant="ghost" size="md" title="Done" onPress={onBack} />
          </>
        }
      >
        <View style={{ alignItems: 'center', gap: space.m, paddingTop: space.xxxl }}>
          <CircleCheck size={64} color={colors.accent} strokeWidth={1.8} />
          <H1 center>{receipt.kind === 'buy' ? 'You own it' : 'Spotted on devnet'}</H1>
          {receipt.kind === 'buy' ? (
            <>
              <Title tabular center>{formatTokenAmount(receipt.outAmount)} {receipt.symbol}</Title>
              <Body muted center>Bought for about {priceFormat(receipt.usd)}. It&apos;s in your wallet now.</Body>
            </>
          ) : (
            <>
              <Title tabular center>{receipt.spot.symbol} at {receipt.spot.priceUsd ? priceFormat(receipt.spot.priceUsd) : 'market price'}</Title>
              <Body muted center>Your paper spot is recorded on Solana devnet. No real money moved.</Body>
            </>
          )}
        </View>
        <Button
          variant="secondary"
          icon={ExternalLink}
          title={receipt.kind === 'buy' ? 'View on Solscan' : 'View on Solana Explorer'}
          onPress={() => { void Linking.openURL(explorer).catch(() => undefined) }}
        />
        <Button
          variant="ghost"
          size="md"
          title={receipt.kind === 'buy' ? 'Buy more' : 'Spot again'}
          onPress={() => { setReceipt(undefined); void quote.refetch() }}
        />
      </Screen>
    )
  }

  const action = !owner ? (
    <Button
      title={busy ? 'Waiting for wallet…' : 'Connect wallet'}
      icon={Wallet}
      loading={busy}
      onPress={() => { void run(async () => { setStage('signing'); await wallet.connect() }) }}
    />
  ) : devnet ? (
    <Button
      title={busy ? stageLabel[stage] : `Paper spot ${params.symbol}`}
      loading={busy}
      disabled={!data}
      onPress={() => { void run(paperSpot) }}
    />
  ) : (
    <Button
      title={busy ? stageLabel[stage] : `Buy ${usd !== null ? priceFormat(usd) : ''} of ${params.symbol}`}
      icon={ShoppingBag}
      loading={busy}
      disabled={!data || noticeAck !== true || check?.level === 'block' || short}
      onPress={() => { void run(buy) }}
    />
  )

  return (
    <Screen
      header={<AppHeader back title={'Buy ' + params.symbol} onBack={() => { if (!busy) onBack() }} />}
      refresh={{ active: quote.isRefetching, run: () => { void quote.refetch() } }}
      footer={action}
    >
      <View style={{ gap: space.xs }}>
        <Body muted>{params.name}</Body>
        {params.issuer ? <Badge>{params.issuer}</Badge> : null}
      </View>

      <Card>
        <Label muted>Mode</Label>
        <Segmented label="Mode" disabled={busy} value={devnet ? 'paper' : 'real'} onChange={(mode) => switchNetwork(mode === 'paper')}
          options={[{ value: 'paper', label: 'Paper spot · devnet' }, { value: 'real', label: 'Buy · mainnet' }]} />
        <Caption muted>{devnet
          ? 'Prices are live from mainnet. Your spot is saved on Solana devnet, and no real money moves.'
          : 'A real purchase on Solana mainnet, routed through Jupiter.'}</Caption>
      </Card>

      <Card>
        <Label muted>Amount</Label>
        <Segmented label="Amount in US dollars" disabled={busy} value={usdValid ? usdValue : -1}
          onChange={(value) => setUsdText(String(value))}
          options={USD_PRESETS.map((value) => ({ value, label: '$' + value }))} />
        <View style={{
          flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingHorizontal: space.m, gap: space.xs,
          borderRadius: radius.m, backgroundColor: colors.elevated, borderWidth: 1, borderColor: usdValid ? 'transparent' : colors.loss,
        }}>
          <Title muted>$</Title>
          <TextInput accessibilityLabel="Custom amount in US dollars" value={usdText} onChangeText={setUsdText} editable={!busy}
            keyboardType="decimal-pad" placeholder="Custom amount" placeholderTextColor={colors.faint} maxLength={6}
            selectionColor={colors.accent} maxFontSizeMultiplier={1.3}
            style={[type.title, { flex: 1, color: colors.text, fontVariant: ['tabular-nums'] }]} />
        </View>
        {!usdValid ? <Notice tone="error">Enter an amount from $1 to $500.</Notice> : null}
        <Label muted>Pay with</Label>
        <Segmented label="Pay with" disabled={busy} value={payWith} options={payOptions}
          onChange={(symbol) => { payPicked.current = true; setPayWith(symbol) }} />
        {seeker.data?.isGenesisHolder ? <Caption muted>Seeker Genesis holder: SKR is picked for you. Switch any time.</Caption> : null}
        {pay.symbol === 'SKR' ? <Caption muted>Paying with SKR, the Seeker token.</Caption> : null}
        <Label muted>Max slippage</Label>
        <Segmented label="Max slippage" size="sm" disabled={busy} value={slippageBps} onChange={setSlippageBps} options={SLIPPAGE_OPTIONS} />
      </Card>

      <Card>
        <Label muted>Your quote</Label>
        {quote.isPending && usd !== null ? (
          <View accessible accessibilityLabel="Finding the best price" style={{ gap: space.s }}>
            <Skeleton.Line width="70%" height={18} />
            <Skeleton.Line width="50%" />
            <Skeleton.Line width="60%" />
          </View>
        ) : null}
        {quote.error ? (
          <>
            <Notice tone="error">{quote.error.message}</Notice>
            <Button variant="secondary" size="md" title="Try again" onPress={() => { void quote.refetch() }} />
          </>
        ) : null}
        {data ? (
          <>
            <QuoteRow emphasis label="You get about" value={`${formatTokenAmount(baseUnitsToNumber(data.outAmount, data.outputDecimals))} ${data.outputSymbol}`} />
            <QuoteRow label="You pay" value={`${formatTokenAmount(spend ?? 0)} ${pay.symbol} (${priceFormat(data.inUsd)})`} />
            {data.pricing.executionPriceUsd ? <QuoteRow label="Price per share" value={priceFormat(data.pricing.executionPriceUsd)} /> : null}
            {reference !== null ? <QuoteRow label={referenceLabel} value={priceFormat(reference)} /> : null}
            {premium !== null ? <QuoteRow label="Vs reference" value={`${Math.abs(premium).toFixed(2)}% ${premium >= 0 ? 'above' : 'below'}`} /> : null}
            <Disclosure title="Details">
              <QuoteRow label="Minimum you get" value={`${formatTokenAmount(baseUnitsToNumber(data.minOutAmount, data.outputDecimals))} ${data.outputSymbol}`} />
              {data.priceImpactPct !== null ? <QuoteRow label="Price impact" value={`${Math.abs(data.priceImpactPct).toFixed(2)}%`} /> : null}
              <QuoteRow label="Route" value={(data.route.length ? data.route.join(' → ') : 'Jupiter') + ' via Jupiter'} />
              {data.feeBps ? <QuoteRow label="Jupiter fee" value={`${(data.feeBps / 100).toFixed(2)}%`} /> : null}
            </Disclosure>
            {check?.messages.map((message) => (
              <Notice key={message} tone={check.level === 'block' ? 'error' : 'warn'}>{message}</Notice>
            ))}
            {short ? <Notice tone="error">{`You have ${formatTokenAmount(balance ?? 0)} ${pay.symbol}. Add funds or pick a smaller amount.`}</Notice> : null}
            <Caption muted>Quote refreshes every 15 seconds. Token prices from GeckoTerminal; reference price from CoinGecko.</Caption>
            <Attribution kind="onchain" />
            {params.referencePriceUsd ? <Attribution kind="market" /> : null}
          </>
        ) : null}
      </Card>

      {owner ? (
        devnet ? (
          <>
            <CopyField label="Devnet wallet" value={owner} />
            <Caption muted>Needs a little devnet SOL for the fee. Get some from the Wallet tab.</Caption>
          </>
        ) : (
          <>
            <CopyField label="Paying from" value={owner} />
            {noticeAck === false ? (
              <Notice tone="warn" title="Before your first buy">
                <View style={{ gap: space.m }}>
                  <Body>Tokenized stocks track a share price but aren&apos;t shares. They aren&apos;t available to US persons. Check the rules where you live. Prices move, and you can lose money.</Body>
                  <Button variant="secondary" size="md" title="I understand" onPress={() => {
                    setNoticeAck(true)
                    void AsyncStorage.setItem(NOTICE_KEY, '1').catch(() => undefined)
                  }} />
                </View>
              </Notice>
            ) : null}
          </>
        )
      ) : null}
      {failure ? <Notice tone="error">{failure}</Notice> : null}
    </Screen>
  )
}
