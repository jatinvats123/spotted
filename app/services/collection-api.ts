import type { LivePrices } from '@/features/collection/types'

const base = (process.env.EXPO_PUBLIC_API_BASE_URL ?? 'http://10.0.2.2:8787').replace(/\/+$/, '')

/** Live prices for up to 30 mints in one call (CoinGecko onchain data, via the Worker). */
export async function getCollectionPrices(mints: string[], signal?: AbortSignal): Promise<LivePrices> {
  if (mints.length === 0) return {}
  let response: Response
  try {
    response = await fetch(base + '/v1/collection/prices?mints=' + mints.map(encodeURIComponent).join(','), { signal })
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') throw error
    throw new Error('Could not reach Spotted. Check your connection.')
  }
  const body = (await response.json().catch(() => null)) as { prices?: LivePrices; error?: { message?: string } } | null
  if (!response.ok || !body?.prices) throw new Error(body?.error?.message ?? 'Prices could not be loaded.')
  return body.prices
}
