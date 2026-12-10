import AsyncStorage from '@react-native-async-storage/async-storage'
import { getAddMemoInstruction } from '@solana-program/memo'
import { getBase64Decoder, getBase64Encoder } from '@solana/kit'
import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Linking, TextInput } from 'react-native'
import { AddressPill, Badge, Body, Button, Card, Page, Source, Title } from '@/components/spotted-ui'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { radius, space, type, useSpottedTheme } from '@/constants/spotted-theme'
import { useCollection } from '@/features/collection/collection-provider'
import { useNetwork } from '@/features/network/use-network'
import { useSeekerStatus } from '@/features/seeker/use-seeker-status'
import { baseUnitsToNumber, formatTokenAmount, premiumPct } from '@/features/trade/amounts'
import { waitForConfirmation } from '@/features/trade/confirm'
import { buildPaperSpotMemo, PaperSpot } from '@/features/trade/memo'
import { PAY_TOKENS, PayToken, SOL_FEE_RESERVE, USD_PRESETS } from '@/features/trade/tokens'
import { parseTradeParams, TradeParams } from '@/features/trade/trade-params'
import { checkQuote, walletErrorMessage } from '@/features/trade/trade-safety'
import { Chips, Label, Notice, Row } from '@/features/trade/trade-ui'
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

export default function TradeScreen() {
  const router = useRouter()
  const params = parseTradeParams(useLocalSearchParams())
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'))

  if (!params) {
    return (
      <Page>
        <Button secondary title="Back" onPress={back} />
        <Card>
          <Body strong>This token can&apos;t be bought from here.</Body>
          <Body muted>The link is missing a valid Solana token. Go back and pick a version to buy.</Body>
        </Card>
      </Page>
    )
  }
  return <TradeForm params={params} onBack={back} />
}

function TradeForm({ params, onBack }: { params: TradeParams; onBack: () => void }) {
  const colors = useSpottedTheme()
  const router = useRouter()
  const collection = useCollection()
  const wallet = useSeekerWallet()
  const network = useNetwork()
  const devnet = wallet.chain === 'solana:devnet'
  const owner = wallet.account?.address

  const [usdText, setUsdText] = useState('5')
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
    // The collection tracks the token's own market price, so "since you spotted" compares like with like.
    collection.add({
      kind: 'paper', symbol: params.symbol, name: params.name, mint: params.mint, rwaId: params.rwaId, issuer: params.issuer,
      priceUsd: data?.pricing.outputPriceUsd ?? spot.priceUsd, signature, cluster: 'solana:devnet',
    })
  }

  if (receipt) {
    return (
      <Page>
        <Title>{receipt.kind === 'buy' ? 'You own it' : 'Spotted on devnet'}</Title>
        <Card>
          {receipt.kind === 'buy' ? (
            <>
              <Body strong>{formatTokenAmount(receipt.outAmount)} {receipt.symbol}</Body>
              <Body muted>Bought for about {priceFormat(receipt.usd)}. It&apos;s in your wallet now.</Body>
              <Button title="View on Solscan" onPress={() => { void Linking.openURL('https://solscan.io/tx/' + receipt.signature).catch(() => undefined) }} />
            </>
          ) : (
            <>
              <Body strong>{receipt.spot.symbol} at {receipt.spot.priceUsd ? priceFormat(receipt.spot.priceUsd) : 'market price'}</Body>
              <Body muted>Your paper spot is recorded on Solana devnet. No real money moved.</Body>
              <Button title="View on Solana Explorer" onPress={() => { void Linking.openURL(receipt.explorerUrl).catch(() => undefined) }} />
            </>
          )}
        </Card>
        <Button title="See it in your Collection" onPress={() => router.replace('/collection')} />
        <Button secondary title="Done" onPress={onBack} />
        <Button secondary title={receipt.kind === 'buy' ? 'Buy more' : 'Spot again'} onPress={() => { setReceipt(undefined); void quote.refetch() }} />
      </Page>
    )
  }

  return (
    <Page refresh={{ active: quote.isRefetching, run: () => { void quote.refetch() } }}>
      <Button secondary title="Back" onPress={onBack} disabled={busy} />
      <Title>Buy {params.symbol}</Title>
      {params.issuer ? <Badge>{params.issuer}</Badge> : null}
      <Body muted>{params.name}</Body>

      <Card>
        <Label>Mode</Label>
        <Chips label="Mode" disabled={busy} value={devnet ? 'paper' : 'real'} onChange={(mode) => switchNetwork(mode === 'paper')}
          options={[{ value: 'real', label: 'Buy (mainnet)' }, { value: 'paper', label: 'Paper spot (devnet)' }]} />
        <Body muted>{devnet
          ? 'Prices are live from mainnet. Your spot is saved on Solana devnet, and no real money moves.'
          : 'A real purchase on Solana mainnet, routed through Jupiter.'}</Body>
      </Card>

      <Card>
        <Label>Amount</Label>
        <Chips label="Amount in US dollars" disabled={busy} value={usdValid ? usdValue : -1}
          onChange={(value) => setUsdText(String(value))}
          options={USD_PRESETS.map((value) => ({ value, label: '$' + value }))} />
        <TextInput accessibilityLabel="Custom amount in US dollars" value={usdText} onChangeText={setUsdText} editable={!busy}
          keyboardType="decimal-pad" placeholder="Custom amount" placeholderTextColor={colors.muted} maxLength={6}
          style={{ minHeight: 48, borderWidth: 1, borderColor: usdValid ? colors.edge : colors.loss, borderRadius: radius.small,
            paddingHorizontal: space.medium, color: colors.text, fontSize: type.title, backgroundColor: colors.background }} />
        {!usdValid ? <Notice tone="error">Enter an amount from $1 to $500.</Notice> : null}
        <Label>Pay with</Label>
        <Chips label="Pay with" disabled={busy} value={payWith} options={payOptions}
          onChange={(symbol) => { payPicked.current = true; setPayWith(symbol) }} />
        {seeker.data?.isGenesisHolder ? <Body muted>Seeker Genesis holder: SKR is picked for you. Switch any time.</Body> : null}
        {pay.symbol === 'SKR' ? <Body muted>Paying with SKR, the Seeker token.</Body> : null}
        <Label>Max slippage</Label>
        <Chips label="Max slippage" disabled={busy} value={slippageBps} onChange={setSlippageBps} options={SLIPPAGE_OPTIONS} />
      </Card>

      <Card>
        <Label>Your quote</Label>
        {quote.isPending && usd !== null ? <Body muted>Finding the best price…</Body> : null}
        {quote.error ? (
          <>
            <Notice tone="error">{quote.error.message}</Notice>
            <Button secondary title="Try again" onPress={() => { void quote.refetch() }} />
          </>
        ) : null}
        {data ? (
          <>
            <Row emphasis label="You get about" value={`${formatTokenAmount(baseUnitsToNumber(data.outAmount, data.outputDecimals))} ${data.outputSymbol}`} />
            <Row label="You pay" value={`${formatTokenAmount(spend ?? 0)} ${pay.symbol} (${priceFormat(data.inUsd)})`} />
            {data.pricing.executionPriceUsd ? <Row label="Price per share" value={priceFormat(data.pricing.executionPriceUsd)} /> : null}
            {reference !== null ? <Row label={referenceLabel} value={priceFormat(reference)} /> : null}
            {premium !== null ? <Row label="Vs reference" value={`${Math.abs(premium).toFixed(2)}% ${premium >= 0 ? 'above' : 'below'}`} /> : null}
            <Row label="Minimum you get" value={`${formatTokenAmount(baseUnitsToNumber(data.minOutAmount, data.outputDecimals))} ${data.outputSymbol}`} />
            {data.priceImpactPct !== null ? <Row label="Price impact" value={`${Math.abs(data.priceImpactPct).toFixed(2)}%`} /> : null}
            <Row label="Route" value={(data.route.length ? data.route.join(' → ') : 'Jupiter') + ' via Jupiter'} />
            {data.feeBps ? <Row label="Jupiter fee" value={`${(data.feeBps / 100).toFixed(2)}%`} /> : null}
            {check?.messages.map((message) => (
              <Notice key={message} tone={check.level === 'block' ? 'error' : 'warn'}>{message}</Notice>
            ))}
            {short ? <Notice tone="error">{`You have ${formatTokenAmount(balance ?? 0)} ${pay.symbol}. Add funds or pick a smaller amount.`}</Notice> : null}
            <Body muted>Quote refreshes every 15 seconds. Token prices from GeckoTerminal; reference price from CoinGecko.</Body>
            <Source onchain />
            {params.referencePriceUsd ? <Source /> : null}
          </>
        ) : null}
      </Card>

      {!owner ? (
        <Button title={busy ? 'Waiting for wallet…' : 'Connect wallet'} disabled={busy}
          onPress={() => { void run(async () => { setStage('signing'); await wallet.connect() }) }} />
      ) : devnet ? (
        <>
          <AddressPill address={owner} label="Devnet wallet" />
          <Button title={busy ? stageLabel[stage] : `Paper spot ${params.symbol}`} disabled={busy || !data}
            onPress={() => { void run(paperSpot) }} />
          <Body muted>Needs a little devnet SOL for the fee. Get some from the Wallet tab.</Body>
        </>
      ) : (
        <>
          <AddressPill address={owner} label="Paying from" />
          {noticeAck === false ? (
            <Card>
              <Body strong>Before your first buy</Body>
              <Body muted>Tokenized stocks track a share price but aren&apos;t shares. They aren&apos;t available to US persons. Check the rules where you live. Prices move, and you can lose money.</Body>
              <Button secondary title="I understand" onPress={() => {
                setNoticeAck(true)
                void AsyncStorage.setItem(NOTICE_KEY, '1').catch(() => undefined)
              }} />
            </Card>
          ) : null}
          <Button title={busy ? stageLabel[stage] : `Buy ${usd !== null ? priceFormat(usd) : ''} of ${params.symbol}`}
            disabled={busy || !data || noticeAck !== true || check?.level === 'block' || short}
            onPress={() => { void run(buy) }} />
        </>
      )}
      {failure ? <Notice tone="error">{failure}</Notice> : null}
    </Page>
  )
}
