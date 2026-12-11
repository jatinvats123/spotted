import type { Verdict } from '@/services/market-api'

export type TradeSide = 'buy' | 'sell'

export const SELL_PERCENTS = [25, 50, 75, 100] as const
export const MAX_BUY_USD = 500
const MAX_SELL_USD = 10_000n
export const QUOTE_REFRESH_MS = 15_000

/** Same thresholds as the server's fair-price verdict: within 0.5% is fair, 2% and beyond is a full premium or discount. */
export function verdictForPremium(premiumPct: number | null): Verdict | null {
  if (premiumPct === null || !Number.isFinite(premiumPct)) return null
  const gap = Math.abs(premiumPct)
  if (gap < 0.5) return 'fair'
  if (gap < 2) return premiumPct > 0 ? 'slight_premium' : 'slight_discount'
  return premiumPct > 0 ? 'premium' : 'discount'
}

/** `percent` of a raw balance in base units, rounded down. BigInt only: base units never go through floats. */
export function sellAmountRaw(balanceRaw: string | null, percent: number): bigint {
  if (!balanceRaw || !/^\d+$/.test(balanceRaw) || !Number.isInteger(percent) || percent <= 0) return 0n
  const balance = BigInt(balanceRaw)
  return percent >= 100 ? balance : (balance * BigInt(percent)) / 100n
}

export function limitSellAmount(amount: bigint, priceUsd: number | null, decimals: number) {
  if (priceUsd === null || !Number.isFinite(priceUsd) || priceUsd <= 0) return { amount, capped: false }
  // Use the price's decimal representation, including very small prices printed in scientific notation.
  const [mantissa, exponent = '0'] = priceUsd.toString().split('e')
  const [whole, fraction = ''] = mantissa.split('.')
  const scale = decimals + fraction.length - Number(exponent)
  const price = BigInt(whole + fraction)
  const max = scale >= 0
    ? (MAX_SELL_USD * 10n ** BigInt(scale)) / price
    : MAX_SELL_USD / (price * 10n ** BigInt(-scale))
  return { amount: amount > max ? max : amount, capped: amount > max }
}

/** The largest whole-cent USD buy the balance covers, capped at the per-trade limit. Null when it can't be known. */
export function maxBuyUsd(balance: number | undefined, tokenPriceUsd: number | null, reserve: number): number | null {
  if (balance === undefined || tokenPriceUsd === null || !(tokenPriceUsd > 0)) return null
  const usd = Math.floor(Math.max(0, balance - reserve) * tokenPriceUsd * 100) / 100
  return Math.min(usd, MAX_BUY_USD)
}

/** Whole seconds until the next quote refresh. */
export function quoteCountdown(updatedAt: number, now: number, intervalMs = QUOTE_REFRESH_MS): number {
  if (!updatedAt) return Math.round(intervalMs / 1000)
  return Math.max(0, Math.ceil((updatedAt + intervalMs - now) / 1000))
}

/** USD received for one stock token. Jupiter's USD estimate is useful if the receive token has no price. */
export function sellPriceUsd(sold: number, received: number, receivePriceUsd: number | null, quotedUsd: number | null): number | null {
  if (sold <= 0) return null
  const value = receivePriceUsd === null ? quotedUsd : received * receivePriceUsd
  return value === null ? null : value / sold
}

export type FooterInput = {
  side: TradeSide
  connected: boolean
  devnet: boolean
  hasQuote: boolean
  blocked: boolean
  short: boolean
  payToken: string
  noticeAcknowledged: boolean
  /** Sell only: the holdings shown belong to the connected wallet (false for the dev-only debug address). */
  ownsHolding: boolean
}

export type FooterState =
  | { kind: 'connect' }
  | { kind: 'paper'; disabled: boolean }
  | { kind: 'switch-to-mainnet' }
  | { kind: 'hold'; label: string; disabled: boolean }

/** What the trade footer shows, with the reason in the label when the hold button is disabled. */
export function footerState(input: FooterInput): FooterState {
  if (!input.connected) return { kind: 'connect' }
  if (input.devnet) return input.side === 'buy' ? { kind: 'paper', disabled: !input.hasQuote } : { kind: 'switch-to-mainnet' }
  const verb = input.side === 'buy' ? 'Hold to buy' : 'Hold to sell'
  if (input.side === 'sell' && !input.ownsHolding) return { kind: 'hold', label: 'Connect the wallet that holds it', disabled: true }
  if (input.short) return { kind: 'hold', label: `Not enough ${input.payToken}`, disabled: true }
  if (!input.noticeAcknowledged) return { kind: 'hold', label: 'Read the notice above first', disabled: true }
  if (!input.hasQuote) return { kind: 'hold', label: verb, disabled: true }
  if (input.blocked) return { kind: 'hold', label: 'Quote blocked: see above', disabled: true }
  return { kind: 'hold', label: verb, disabled: false }
}
