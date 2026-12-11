export interface StockHit {
  id: string
  company: string
  ticker: string
}

export interface StockVersion {
  rwaId: string
  tokenId: string
  issuer: string | null
  symbol: string
  name: string
  image: string | null
  solanaMint: string | null
  priceUsd: number | null
  priceSource: 'coingecko' | 'geckoterminal' | null
  change24h: number | null
  liquidityUsd: number | null
  volume24hUsd: number | null
  gtScore: number | null
  holders: number | null
  /** Distance from `fair.reference`, in percent. */
  premiumPct: number | null
  verdict: Verdict | null
}

export type Verdict = 'fair' | 'slight_premium' | 'slight_discount' | 'premium' | 'discount'

export interface PerpSource {
  exchange: string
  symbol: string
  index: number
  openInterestUsd: number
  fundingRate: number | null
  lastTradedAt: string
}

export interface FairPrice {
  perpIndex: number | null
  tokenizedMarket: number | null
  reference: number | null
  referenceKind: 'perp_index' | 'tokenized_market' | null
  fundingRate: number | null
  sources: PerpSource[]
  asOf: string
}

export interface StockDetail {
  company: string
  ticker: string
  referencePrice: number | null
  referencePriceKind: 'perp_index' | 'tokenized_market' | null
  fair: FairPrice
  versions: StockVersion[]
}

export interface HolderDistribution {
  top10: number | null
  from11to20: number | null
  from21to40: number | null
  rest: number | null
}

export interface GtScoreDetails {
  pool: number | null
  transaction: number | null
  creation: number | null
  info: number | null
  holders: number | null
}

export interface TokenDetail {
  mint: string
  name: string
  symbol: string
  image: string | null
  priceUsd: number | null
  change24h: number | null
  gtScore: number | null
  holders: number | null
  mintAuthority: string | null
  freezeAuthority: string | null
  topPools: { address: string; name: string; liquidityUsd: number | null; volume24hUsd: number | null }[]
  gtScoreDetails: GtScoreDetails | null
  holderDistribution: HolderDistribution | null
  isHoneypot: 'yes' | 'no' | 'unknown' | null
  developerHoldingPct: number | null
  coingeckoCoinId: string | null
  categories: string[]
}

export type ChartRange = '1D' | '1W' | '1M' | '3M'

export interface Candle { t: number; o: number; h: number; l: number; c: number; v: number }

export interface TokenOhlcv {
  range: ChartRange
  candles: Candle[]
  base: { symbol: string | null; name: string | null }
  quote: { symbol: string | null }
}

export interface ActivityTrade {
  kind: 'buy' | 'sell'
  usd: number
  priceUsd: number | null
  wallet: string
  ts: number
  txHash: string | null
  dex: string | null
}

export interface ActivityWindow { buys: number; sells: number; buyUsd: number; sellUsd: number; uniqueWallets: number }

export interface TokenActivity {
  trades: ActivityTrade[]
  h1: ActivityWindow
  h24: ActivityWindow
  sampleSize: number
  oldestTs: number | null
}

export interface TokenHolders {
  count: number | null
  change30d: number | null
  changePct30d: number | null
  series: [number, number][]
  top: { rank: number; address: string; label: string | null; percentage: number | null; valueUsd: number | null }[]
  distribution: HolderDistribution | null
}

export interface Holding {
  mint: string
  symbol: string
  name: string
  coinId: string | null
  isStock: boolean
  image: string | null
  decimals: number | null
  balance: number | null
  balanceRaw: string | null
  priceUsd: number | null
  valueUsd: number
  change24h: number | null
  exitLiquidityUsd: number | null
  thinExit: boolean
  avgBuyPriceUsd: number | null
  unrealizedPnlUsd: number | null
  unrealizedPnlPct: number | null
  realizedPnlUsd: number | null
}

export interface Portfolio {
  address: string
  asOf: string
  pnlAvailable: boolean
  totalValueUsd: number
  stocksValueUsd: number
  otherValueUsd: number
  unrealizedPnlUsd: number | null
  realizedPnlUsd: number | null
  holdings: Holding[]
}

export interface DiscoverItem {
  rwaId: string
  company: string
  ticker: string
  tokenId: string
  symbol: string
  mint: string
  issuer: string | null
  image: string | null
  priceUsd: number | null
  change24h: number | null
  volume24hUsd: number | null
  liquidityUsd: number | null
  marketCapUsd: number | null
}

export type Discover =
  | { catalogPending: true; items: [] }
  | {
    catalogPending?: undefined
    asOf: string
    catalogBuiltAt: string
    items: DiscoverItem[]
    gainers: DiscoverItem[]
    losers: DiscoverItem[]
    mostTraded: DiscoverItem[]
    mostLiquid: DiscoverItem[]
    mood: { value: number; label: string } | null
  }

export interface IssuerProfile {
  id: string
  name: string
  image: string | null
  tokenCount: number | null
}

export interface FxRates {
  base: 'USD'
  rates: Record<string, number>
  source: 'coingecko-usdc'
  asOf: string
}

const base = (process.env.EXPO_PUBLIC_API_BASE_URL ?? 'http://10.0.2.2:8787').replace(/\/+$/, '')

/** An API error that keeps the HTTP status, e.g. 429 for rate limits. */
export class MarketError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) {
    super(message)
    this.name = 'MarketError'
  }
}

export async function marketRequest<T>(path: string, signal: AbortSignal, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(base + path, { ...init, signal })
  } catch (error) {
    if (signal.aborted || (error instanceof Error && error.name === 'AbortError')) throw error
    throw new MarketError('Could not reach Spotted. Check your connection.', 0)
  }
  if (!response.ok) {
    const responseBody: { error?: { message?: string; code?: string } } | null = await response.json().catch(() => null)
    throw new MarketError(responseBody?.error?.message ?? 'The request failed. Try again.', response.status, responseBody?.error?.code)
  }
  return response.json() as Promise<T>
}

export function searchStocks(query: string, signal: AbortSignal) {
  return marketRequest<{ stocks: StockHit[] }>('/v1/search?q=' + encodeURIComponent(query), signal)
}

export function getStock(id: string, signal: AbortSignal) {
  return marketRequest<StockDetail>('/v1/stock/' + encodeURIComponent(id), signal)
}

export function getStockChart(id: string, signal: AbortSignal) {
  return marketRequest<[number, number][]>('/v1/rwa/' + encodeURIComponent(id) + '/chart?days=7', signal)
}

export function getToken(mint: string, signal: AbortSignal) {
  return marketRequest<TokenDetail>('/v1/onchain/token/' + encodeURIComponent(mint), signal)
}

export function getTokenOhlcv(mint: string, range: ChartRange, signal: AbortSignal) {
  return marketRequest<TokenOhlcv>('/v1/onchain/token/' + encodeURIComponent(mint) + '/ohlcv?range=' + range, signal)
}

export function getTokenActivity(mint: string, signal: AbortSignal) {
  return marketRequest<TokenActivity>('/v1/onchain/token/' + encodeURIComponent(mint) + '/activity', signal)
}

export function getTokenHolders(mint: string, signal: AbortSignal) {
  return marketRequest<TokenHolders>('/v1/onchain/token/' + encodeURIComponent(mint) + '/holders', signal)
}

export function getPortfolio(address: string, signal: AbortSignal) {
  return marketRequest<Portfolio>('/v1/wallet/' + encodeURIComponent(address) + '/portfolio', signal)
}

export function getDiscover(signal: AbortSignal) {
  return marketRequest<Discover>('/v1/discover', signal)
}

export function getFx(signal: AbortSignal) {
  return marketRequest<FxRates>('/v1/fx', signal)
}

export const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })

export function getIssuer(name: string, signal: AbortSignal) {
  return marketRequest<IssuerProfile>('/v1/issuer?name=' + encodeURIComponent(name), signal)
}
