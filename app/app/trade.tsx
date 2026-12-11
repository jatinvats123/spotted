import AsyncStorage from '@react-native-async-storage/async-storage'
import { getAddMemoInstruction } from '@solana-program/memo'
import { getBase64Decoder, getBase64Encoder } from '@solana/kit'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import * as Haptics from 'expo-haptics'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { Check, Circle } from 'lucide-react-native'
import { useEffect, useRef, useState } from 'react'
import { View } from 'react-native'
import {
  AmountDisplay, AppHeader, Attribution, Body, BodyStrong, Button, Caption, Card, CopyField, Disclosure,
  H2, HoldToConfirm, Label, ListRow, Notice, Screen, Segmented, Skeleton, TokenLogo, VerdictChip,
} from '@/components/ui'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { useTheme } from '@/constants/spotted-theme'
import { useCollection } from '@/features/collection/collection-provider'
import type { NewSpot } from '@/features/collection/types'
import { useMoney } from '@/features/currency/currency'
import { formatMoney } from '@/features/currency/format-money'
import { queryKeys, usePortfolio, useToken } from '@/features/data/queries'
import { useNetwork } from '@/features/network/use-network'
import { usePortfolioAddress } from '@/features/portfolio/use-portfolio-address'
import { ConnectWalletButton } from '@/features/seeker/connect-button'
import { useSeekerStatus } from '@/features/seeker/use-seeker-status'
import { baseUnitsToNumber, formatTokenAmount, premiumPct } from '@/features/trade/amounts'
import { trackSubmittedSpot, waitForConfirmation } from '@/features/trade/confirm'
import { buildPaperSpotMemo } from '@/features/trade/memo'
import { ReceiptScreen, type TradeReceipt } from '@/features/trade/receipt'
import { PAY_TOKENS, type PayToken, SOL_FEE_RESERVE, USD_PRESETS } from '@/features/trade/tokens'
import { footerState, limitSellAmount, MAX_BUY_USD, maxBuyUsd, QUOTE_REFRESH_MS, quoteCountdown, SELL_PERCENTS, sellAmountRaw, sellPriceUsd, verdictForPremium } from '@/features/trade/trade-logic'
import { parseTradeParams, type TradeParams } from '@/features/trade/trade-params'
import { checkQuote, walletErrorMessage } from '@/features/trade/trade-safety'
import { usePayBalances } from '@/features/trade/use-pay-balances'
import { executeSwap, getSwapQuote, type QuoteInput } from '@/services/trade-api'

const NOTICE_KEY = 'spotted:trade-notice-ack:v1'
const SLIPPAGE_OPTIONS = [
  { value: 50, label: '0.5%' }, { value: 100, label: '1%' }, { value: 300, label: '3%' },
]
const RECEIVE_OPTIONS = [{ value: 'USDC', label: 'USDC' }, { value: 'SOL', label: 'SOL' }] as const
const priceFormat = (usd: number | null) => formatMoney(usd, 'USD', 1)
const tokenAmount = (raw: string | bigint, decimals: number, symbol: string) =>
  formatTokenAmount(baseUnitsToNumber(raw, decimals)) + ' ' + symbol

function QuoteRow({ label, value }: { label: string; value: string }) {
  const { space } = useTheme()
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: space.l, minHeight: 28 }}>
      <Body muted style={{ flexShrink: 1 }}>{label}</Body>
      <BodyStrong tabular style={{ textAlign: 'right', flexShrink: 1 }}>{value}</BodyStrong>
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
        <Notice tone="error" title="This token is unavailable for trading.">
          The link is missing a valid Solana token. Go back and pick a version to trade.
        </Notice>
      </Screen>
    )
  }
  return <TradeForm key={(params.side ?? 'buy') + ':' + params.mint} params={params} onBack={back} />
}

function TradeForm({ params, onBack }: { params: TradeParams; onBack: () => void }) {
  const { colors, space } = useTheme()
  const wallet = useSeekerWallet()
  const network = useNetwork()
  const collection = useCollection()
  const money = useMoney()
  const queryClient = useQueryClient()
  const selling = params.side === 'sell'
  const devnet = wallet.chain === 'solana:devnet'
  const owner = wallet.account?.address
  const portfolioAddress = usePortfolioAddress()
  const ownsHolding = !!owner && portfolioAddress === owner
  const portfolio = usePortfolio(selling ? portfolioAddress : undefined)
  const holding = portfolio.data?.holdings.find(({ mint }) => mint === params.mint)
  const token = useToken(selling && !params.symbol ? params.mint : undefined)
  const symbol = params.symbol || holding?.symbol || token.data?.symbol || 'token'

  const [usdText, setUsdText] = useState(() => String(params.usd ?? 5))
  const [payWith, setPayWith] = useState<PayToken['symbol']>('USDC')
  const [receiveWith, setReceiveWith] = useState<'USDC' | 'SOL'>('USDC')
  const [percent, setPercent] = useState<number>(25)
  const [slippageBps, setSlippageBps] = useState(50)
  const [stage, setStage] = useState<string>()
  const [failure, setFailure] = useState<string>()
  const [receipt, setReceipt] = useState<TradeReceipt>()
  const [noticeAck, setNoticeAck] = useState<boolean>()
  const [now, setNow] = useState(Date.now)
  const running = useRef(false)
  const walletScope = useRef<{ owner?: string; chain: string } | null>(null)

  useEffect(() => {
    walletScope.current = { owner, chain: wallet.chain }
    return () => { walletScope.current = null }
  }, [owner, wallet.chain])
  useEffect(() => {
    void AsyncStorage.getItem(NOTICE_KEY).then((value) => setNoticeAck(value === '1')).catch(() => setNoticeAck(false))
  }, [])
  useEffect(() => {
    if (receipt) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [receipt])

  const seeker = useSeekerStatus(selling ? undefined : owner)
  const payPicked = useRef(false)
  useEffect(() => {
    if (seeker.data?.isGenesisHolder && !payPicked.current) setPayWith('SKR')
  }, [seeker.data?.isGenesisHolder])

  const entered = Number(usdText)
  const usd = entered >= 1 && entered <= MAX_BUY_USD ? Math.round(entered * 100) / 100 : null
  const [quoteUsd, setQuoteUsd] = useState(usd)
  useEffect(() => {
    const timer = setTimeout(() => setQuoteUsd(usd), 400)
    return () => clearTimeout(timer)
  }, [usd])

  const pay = PAY_TOKENS.find((choice) => choice.symbol === payWith)!
  const receive = PAY_TOKENS.find((choice) => choice.symbol === receiveWith)!
  const payOptions = seeker.data?.isGenesisHolder ? [PAY_TOKENS[2], ...PAY_TOKENS.slice(0, 2)] : PAY_TOKENS
  const balances = usePayBalances(!selling && !devnet ? owner : undefined)
  const balance = balances.data?.[pay.symbol]
  const reserve = pay.symbol === 'SOL' ? SOL_FEE_RESERVE : 0
  const decimals = holding?.decimals
  const sellOptions = SELL_PERCENTS.map((value) => {
    const rawAmount = sellAmountRaw(holding?.balanceRaw ?? null, value)
    const { amount, capped } = decimals == null
      ? { amount: 0n, capped: false }
      : limitSellAmount(rawAmount, holding?.priceUsd ?? null, decimals)
    return { value, amount, label: capped ? 'Max $10k' : value + '%' }
  })
  const amount = sellOptions.find((option) => option.value === percent)?.amount ?? 0n
  const sellValue = decimals != null && holding?.priceUsd != null ? baseUnitsToNumber(amount, decimals) * holding.priceUsd : null
  const taker = !devnet && (!selling || ownsHolding) ? owner : undefined
  const input: QuoteInput | null = selling
    ? amount > 0n ? { inputMint: params.mint, outputMint: receive.mint, amount: String(amount), taker, slippageBps } : null
    : quoteUsd !== null ? { inputMint: pay.mint, outputMint: params.mint, usd: quoteUsd, taker, slippageBps } : null

  const quote = useQuery({
    queryKey: ['swap-quote', input],
    enabled: !!input && !receipt,
    refetchInterval: stage || receipt ? false : QUOTE_REFRESH_MS,
    retry: 1,
    queryFn: ({ signal }) => getSwapQuote(input!, signal),
  })
  const ready = selling || usd === quoteUsd
  const data = ready ? quote.data : undefined
  const reference = params.referencePriceUsd ?? data?.pricing.outputPriceUsd ?? null
  const premium = selling ? null : premiumPct(data?.pricing.executionPriceUsd ?? null, reference)
  const check = data ? checkQuote(data, premium) : null
  const max = maxBuyUsd(balance, quote.data?.pricing.inputPriceUsd ?? null, reserve)
  const short = selling
    ? portfolio.isSuccess && amount === 0n
    : !devnet && balance !== undefined && (data
      ? balance - reserve < baseUnitsToNumber(data.inAmount, data.inputDecimals)
      : balance <= reserve)
  const footer = footerState({
    side: selling ? 'sell' : 'buy', connected: !!owner, devnet, hasQuote: !!data && !quote.isError,
    blocked: check?.level === 'block', short, payToken: selling ? symbol : pay.symbol,
    noticeAcknowledged: noticeAck === true, ownsHolding,
  })

  async function run(action: () => Promise<void>) {
    if (running.current) return
    running.current = true
    setFailure(undefined)
    try {
      await action()
    } catch (error) {
      setFailure(walletErrorMessage(error))
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => undefined)
    } finally {
      running.current = false
      setStage(undefined)
    }
  }

  function switchNetwork(toDevnet: boolean) {
    if (running.current) return
    const next = network.networks.find((choice) => (choice.id === 'solana:devnet') === toDevnet)
    if (next) {
      setFailure(undefined)
      network.setSelectedNetwork(next)
    }
  }

  async function showSubmittedSpot(details: TradeReceipt, spot: NewSpot, cluster: 'devnet' | 'mainnet') {
    const status = await trackSubmittedSpot(collection, spot,
      () => setReceipt({ ...details, status: 'confirming' }),
      () => waitForConfirmation(wallet.client, details.signature, cluster),
    )
    setReceipt({ ...details, status })
  }

  async function trade() {
    if (!owner || devnet || !input || footer.kind !== 'hold' || footer.disabled) return
    setStage('Getting a final price…')
    const fresh = await getSwapQuote({ ...input, taker: owner })
    const freshPremium = selling ? null : premiumPct(fresh.pricing.executionPriceUsd, reference)
    const freshCheck = checkQuote(fresh, freshPremium)
    if (freshCheck.level === 'block') throw new Error(freshCheck.messages.join(' '))
    if (!fresh.transaction || !fresh.requestId) throw new Error('This order could not be built. Try again in a moment.')
    if (selling && (fresh.inAmount !== input.amount || fresh.inputDecimals !== decimals)) {
      throw new Error('The sale amount has changed. Refresh your balance and try again.')
    }
    if (!selling && balance !== undefined && balance - reserve < baseUnitsToNumber(fresh.inAmount, fresh.inputDecimals)) {
      throw new Error('Not enough ' + pay.symbol)
    }
    if (walletScope.current?.owner !== owner || walletScope.current.chain !== wallet.chain) {
      throw new Error('Your wallet changed. Get a new quote and try again.')
    }

    setStage('Approve in your wallet…')
    const signed = await wallet.signTransaction(new Uint8Array(getBase64Encoder().encode(fresh.transaction)))
    setStage('Sending your order…')
    const result = await executeSwap({
      signedTransaction: getBase64Decoder().decode(signed),
      requestId: fresh.requestId,
      lastValidBlockHeight: fresh.lastValidBlockHeight,
    })
    if (result.status !== 'success' || !result.signature) {
      throw new Error(result.error ?? 'The order did not complete. Check your wallet before retrying.')
    }
    const inRaw = result.totalInputAmount
    const outRaw = result.totalOutputAmount
    const outAmount = outRaw === null ? null : baseUnitsToNumber(outRaw, fresh.outputDecimals)
    const inAmount = inRaw === null ? null : baseUnitsToNumber(inRaw, fresh.inputDecimals)
    let priceUsd: number | null = null
    if (inAmount !== null && outAmount !== null) {
      priceUsd = selling
        ? sellPriceUsd(inAmount, outAmount, fresh.pricing.outputPriceUsd, null)
        : outAmount > 0 ? inAmount * fresh.pricing.inputPriceUsd / outAmount : null
    }
    const details: TradeReceipt = {
      kind: selling ? 'sell' : 'buy', symbol, signature: result.signature,
      explorerUrl: 'https://solscan.io/tx/' + result.signature,
      paid: inRaw === null ? null : tokenAmount(inRaw, fresh.inputDecimals, selling ? symbol : pay.symbol),
      received: outRaw === null ? null : tokenAmount(outRaw, fresh.outputDecimals, fresh.outputSymbol),
      amount: outAmount, receiveSymbol: fresh.outputSymbol, priceUsd,
      company: params.name || symbol, rwaId: params.rwaId,
    }
    void queryClient.invalidateQueries({ queryKey: queryKeys.portfolio(owner) })
    if (!selling) {
      void balances.refetch()
      await showSubmittedSpot(details, {
        kind: 'buy', symbol, name: params.name || symbol, mint: params.mint, rwaId: params.rwaId, issuer: params.issuer,
        priceUsd, signature: result.signature, cluster: 'solana:mainnet', amount: outAmount ?? undefined,
      }, 'mainnet')
    } else {
      setReceipt(details)
    }
  }

  async function paperSpot() {
    if (!owner || !devnet || !data || selling || footer.kind !== 'paper' || footer.disabled) return
    setStage('Approve in your wallet…')
    const spot = {
      symbol, mint: params.mint, priceUsd: data.pricing.executionPriceUsd ?? reference,
      unixTs: Math.floor(Date.now() / 1000),
    }
    const signature = await wallet.sendTransactions([getAddMemoInstruction({ memo: buildPaperSpotMemo(spot) })])
    await showSubmittedSpot({
      kind: 'paper', symbol, signature, explorerUrl: network.getExplorerUrl('tx/' + signature),
      paid: null, received: null, amount: null, receiveSymbol: symbol, priceUsd: spot.priceUsd,
      company: params.name || symbol, rwaId: params.rwaId,
    }, {
      kind: 'paper', symbol, name: params.name, mint: params.mint, rwaId: params.rwaId, issuer: params.issuer,
      priceUsd: data.pricing.outputPriceUsd ?? spot.priceUsd, signature, cluster: 'solana:devnet',
    }, 'devnet')
  }

  if (receipt) return <ReceiptScreen receipt={receipt} onDone={onBack} formatUsd={priceFormat} />

  const action = footer.kind === 'connect'
    ? <ConnectWalletButton variant="connect" disabled={!!stage} onSuccess={() => setFailure(undefined)} />
    : footer.kind === 'switch-to-mainnet'
      ? <Button title="Switch to mainnet to sell" onPress={() => switchNetwork(false)} />
      : footer.kind === 'paper'
        ? <Button title={stage ?? 'Paper spot (free)'} loading={!!stage} disabled={footer.disabled} onPress={() => void run(paperSpot)} />
        : <HoldToConfirm label={stage ?? footer.label} disabled={!!stage || footer.disabled} onConfirm={() => void run(trade)} />
  const displayedPrice = data && selling
    ? sellPriceUsd(
      baseUnitsToNumber(data.inAmount, data.inputDecimals),
      baseUnitsToNumber(data.outAmount, data.outputDecimals),
      data.pricing.outputPriceUsd,
      data.outUsd,
    )
    : data?.pricing.executionPriceUsd ?? null

  return (
    <Screen
      header={<AppHeader back title={(selling ? 'Sell ' : 'Buy ') + symbol} onBack={() => { if (!running.current) onBack() }} />}
      refresh={{ active: quote.isRefetching || portfolio.isRefetching, run: () => {
        if (input) void quote.refetch()
        if (selling && portfolioAddress) void portfolio.refetch()
      } }}
      footer={action}
    >
      {!selling ? (
        <Card>
          <Segmented label="Mode" disabled={!!stage} value={devnet ? 'paper' : 'real'}
            onChange={(mode) => switchNetwork(mode === 'paper')}
            options={[{ value: 'paper', label: 'Paper spot · devnet' }, { value: 'real', label: 'Buy · mainnet' }]} />
          {devnet ? <Caption muted>Prices are from mainnet. Your spot is saved on Solana devnet.</Caption> : null}
        </Card>
      ) : null}
      <Card>
        <Label muted>Amount</Label>
        {selling ? (
          <>
            <AmountDisplay readOnly prefix="" suffix={symbol} value={decimals != null ? formatTokenAmount(baseUnitsToNumber(amount, decimals)) : '—'}
              accessibilityLabel="Amount to sell" hint={sellValue != null ? <Caption muted tabular>{'≈ ' + priceFormat(sellValue)}</Caption> : undefined} />
            <Segmented label="Share of balance" disabled={!!stage || !holding?.balanceRaw} value={percent}
              onChange={setPercent} options={sellOptions} />
            <Caption muted>Up to $10,000 per sale</Caption>
            {portfolio.error ? <Notice tone="error">Could not load holdings. Pull down to retry.</Notice> : null}
            {portfolio.isSuccess && !holding ? <Notice tone="info">{'Not enough ' + symbol}</Notice> : null}
            {holding && !holding.balanceRaw ? <Notice tone="warn">The exact token balance is unavailable. Pull down to retry.</Notice> : null}
            <Label muted>Receive</Label>
            <Segmented label="Receive" disabled={!!stage} value={receiveWith} onChange={setReceiveWith} options={RECEIVE_OPTIONS} />
            {holding ? <Attribution kind="onchain" /> : null}
          </>
        ) : (
          <>
            <AmountDisplay value={usdText} onChange={setUsdText} readOnly={!!stage}
              hint={money.code !== 'USD' && usd !== null ? <Caption muted tabular>{'≈ ' + money.format(usd, { cents: true })}</Caption> : undefined} />
            {money.code !== 'USD' && usd !== null ? <Attribution kind="market" /> : null}
            <Segmented label="Amount in US dollars" disabled={!!stage} value={usd ?? -1} onChange={(value) => setUsdText(String(value))}
              options={USD_PRESETS.map((value) => ({ value, label: '$' + value }))} />
            {max !== null ? <Button variant="ghost" size="md" title="Max" disabled={!!stage || max < 1} onPress={() => setUsdText(String(max))} /> : null}
            {usd === null ? <Notice tone="error">Enter an amount from $1 to $500.</Notice> : null}
          </>
        )}
      </Card>
      {!selling ? (
        <Card>
          <Label muted>Pay with</Label>
          {payOptions.map((option) => (
            <ListRow key={option.mint} left={<TokenLogo label={option.symbol} size={36} />} title={option.symbol}
              accessibilityLabel={'Pay with ' + option.symbol + (payWith === option.symbol ? ', selected' : '')}
              right={<View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
                {balances.data ? <Caption muted tabular>{formatTokenAmount(balances.data[option.symbol])}</Caption> : null}
                {payWith === option.symbol ? <Check size={18} color={colors.accent} /> : <Circle size={18} color={colors.faint} />}
              </View>}
              onPress={stage ? undefined : () => { payPicked.current = true; setPayWith(option.symbol) }} />
          ))}
        </Card>
      ) : null}
      <Card>
        <Label muted>Your quote</Label>
        {input && (!ready || quote.isPending) ? <Skeleton.Line width="75%" height={22} /> : null}
        {ready && quote.error ? (
          <>
            <Notice tone="error">{quote.error.message}</Notice>
            <Button variant="secondary" size="md" title="Try again" onPress={() => void quote.refetch()} />
          </>
        ) : null}
        {data ? (
          <>
            <H2 tabular>{'You get ≈ ' + (selling && receiveWith === 'USDC'
              ? '$' + formatTokenAmount(baseUnitsToNumber(data.outAmount, data.outputDecimals)) + ' USDC'
              : tokenAmount(data.outAmount, data.outputDecimals, data.outputSymbol))}</H2>
            <QuoteRow label={selling ? 'You sell' : 'You pay'} value={tokenAmount(data.inAmount, data.inputDecimals, selling ? symbol : pay.symbol)} />
            <QuoteRow label="Price per token" value={priceFormat(displayedPrice)} />
            {!selling && premium !== null ? <VerdictChip verdict={verdictForPremium(premium)} premiumPct={premium} /> : null}
          </>
        ) : null}
        <Disclosure title="Details">
          {data ? (
            <>
              <QuoteRow label="Minimum received" value={tokenAmount(data.minOutAmount, data.outputDecimals, data.outputSymbol)} />
              <QuoteRow label="Price impact" value={data.priceImpactPct == null ? '—' : Math.abs(data.priceImpactPct).toFixed(2) + '%'} />
              <QuoteRow label="Route" value={data.route.length ? data.route.join(' → ') : 'Jupiter'} />
              <QuoteRow label="Jupiter fee" value={data.feeBps == null ? '—' : (data.feeBps / 100).toFixed(2) + '%'} />
            </>
          ) : null}
          <Segmented label="Max slippage" size="sm" disabled={!!stage} value={slippageBps} onChange={setSlippageBps} options={SLIPPAGE_OPTIONS} />
        </Disclosure>
        {check?.messages.map((message) => <Notice key={message} tone={check.level === 'block' ? 'error' : 'warn'}>{message}</Notice>)}
        {short && !selling ? <Notice tone="error">{'Not enough ' + pay.symbol + '. Add funds or choose a smaller amount.'}</Notice> : null}
        {data ? <Caption muted>{'Quote refreshes in ' + quoteCountdown(quote.dataUpdatedAt, now) + 's'}</Caption> : null}
        <Caption muted>Not financial advice. Quotes by Jupiter · prices by CoinGecko</Caption>
        <Attribution kind="onchain" />
        {!selling && params.referencePriceUsd != null ? <Attribution kind="market" /> : null}
      </Card>
      {owner ? (
        <>
          <CopyField label={devnet ? 'Devnet wallet' : 'Trading from'} value={owner} />
          {devnet && !selling ? <Caption muted>Get devnet SOL for the network fee in Profile.</Caption> : null}
          {!devnet && noticeAck === false ? (
            <Notice tone="warn" title="Before your first trade">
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
      ) : null}
      {failure ? <Notice tone="error">{failure}</Notice> : null}
    </Screen>
  )
}

