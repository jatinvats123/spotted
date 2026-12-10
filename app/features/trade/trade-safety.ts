import type { SwapQuote } from '@/services/trade-api'

/** Show a warning above this price impact (percent). */
export const IMPACT_WARN_PCT = 1
/** Refuse to buy above this price impact (percent). */
export const IMPACT_BLOCK_PCT = 5
/** Warn when paying this far above the reference price (percent). */
export const PREMIUM_WARN_PCT = 2

export type QuoteCheck = { level: 'ok' | 'warn' | 'block'; messages: string[] }

export function checkQuote(quote: Pick<SwapQuote, 'priceImpactPct' | 'error'>, premium: number | null): QuoteCheck {
  const messages: string[] = []
  let level: QuoteCheck['level'] = 'ok'
  const raise = (next: QuoteCheck['level']) => {
    if (next === 'block' || (next === 'warn' && level === 'ok')) level = next
  }
  if (quote.error) {
    raise('block')
    messages.push(quote.error.message)
  }
  const impact = quote.priceImpactPct === null ? null : Math.abs(quote.priceImpactPct)
  if (impact !== null && impact > IMPACT_BLOCK_PCT) {
    raise('block')
    messages.push(`Price impact is ${impact.toFixed(1)}%. Try a smaller amount.`)
  } else if (impact !== null && impact > IMPACT_WARN_PCT) {
    raise('warn')
    messages.push(`Price impact is ${impact.toFixed(1)}%.`)
  }
  if (premium !== null && premium > PREMIUM_WARN_PCT) {
    raise('warn')
    messages.push(`You'd pay ${premium.toFixed(1)}% above the reference price.`)
  }
  return { level, messages }
}

type WalletErrorLike = { code?: unknown } | null | undefined

export function walletErrorMessage(error: unknown): string {
  const code = error && typeof error === 'object' && 'code' in error ? (error as WalletErrorLike)?.code : undefined
  switch (code) {
    case 'no-wallet-found':
      return 'Install an Android wallet that supports Mobile Wallet Adapter, then try again.'
    case 'authorization-declined':
    case 'request-declined':
    case 'cancelled':
      return 'You declined the request in your wallet.'
    case 'association-failed':
    case 'session-closed':
    case 'no-activity':
      return 'Could not reach your wallet. Open it, unlock it, then try again.'
    default:
      return error instanceof Error ? error.message : 'Something went wrong. Try again.'
  }
}
