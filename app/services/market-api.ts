export interface StockHit {
  id: string
  company: string
  ticker: string
}

interface StockVersion {
  tokenId: string
  issuer: string | null
  symbol: string
  name: string
  solanaMint: string | null
  priceUsd: number | null
  priceSource: 'coingecko' | 'geckoterminal' | null
  change24h: number | null
  liquidityUsd: number | null
  volume24hUsd: number | null
}

interface StockDetail {
  company: string
  ticker: string
  referencePrice: number | null
  versions: StockVersion[]
}

const base = (process.env.EXPO_PUBLIC_API_BASE_URL ?? 'http://10.0.2.2:8787').replace(/\/+$/, '')

async function marketRequest<T>(path: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(base + path, { signal })
  if (!response.ok) {
    const responseBody: { error?: { message?: string } } | null = await response.json().catch(() => null)
    throw new Error(responseBody?.error?.message ?? 'Market data could not be loaded.')
  }
  return response.json() as Promise<T>
}

export function searchStocks(query: string, signal: AbortSignal) {
  return marketRequest<{ stocks: StockHit[] }>('/v1/search?q=' + encodeURIComponent(query), signal)
}

export function getStock(id: string, signal: AbortSignal) {
  return marketRequest<StockDetail>('/v1/stock/' + encodeURIComponent(id), signal)
}

export const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
