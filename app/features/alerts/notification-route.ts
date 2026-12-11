import type { Href } from 'expo-router'
import { tradeHref } from '@/features/trade/trade-params'

const mintPattern = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/
const stockPattern = /^[a-z0-9-]{1,80}$/
const defaultAction = 'expo.modules.notifications.actions.DEFAULT'

export function notificationHref(action: string, data: Record<string, unknown>): Href | null {
  if (action === 'open-portfolio' || (action === defaultAction && data.digest === true)) return '/portfolio'
  const mint = typeof data.mint === 'string' && mintPattern.test(data.mint) ? data.mint : null
  const rwaId = typeof data.rwaId === 'string' && stockPattern.test(data.rwaId) ? data.rwaId : undefined
  if (action === 'buy' && mint && typeof data.symbol === 'string' && data.symbol.trim()) {
    return tradeHref({ mint, symbol: data.symbol, name: data.symbol, rwaId, usd: 5, side: 'buy' })
  }
  if (action !== 'open' && action !== defaultAction) return null
  if (rwaId) return { pathname: '/stock/[id]', params: { id: rwaId } }
  if (mint) return { pathname: '/token/[mint]', params: { mint } }
  return typeof data.spotId === 'string' ? '/collection' : null
}
