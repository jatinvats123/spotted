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
}

interface StockDetail {
  company: string
  ticker: string
  referencePrice: number | null
  versions: StockVersion[]
}

interface TokenDetail {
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
}

const base = (process.env.EXPO_PUBLIC_API_BASE_URL ?? 'http://10.0.2.2:8787').replace(/\/+$/, '')

export async function marketRequest<T>(path: string, signal: AbortSignal, init?: RequestInit): Promise<T> {
  const response = await fetch(base + path, { ...init, signal })
  if (!response.ok) {
    const responseBody: { error?: { message?: string } } | null = await response.json().catch(() => null)
    throw new Error(responseBody?.error?.message ?? 'The request failed. Try again.')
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

export const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
