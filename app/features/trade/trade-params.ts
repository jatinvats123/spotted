import type { Href } from 'expo-router'

/**
 * Hand-off contract between Phase 2 and Phase 3. Keep this shape stable.
 *
 * Phase 2 (stock "Which one should I buy?" screen) links to the trade screen with `tradeHref()`.
 * Phase 3 owns `app/trade.tsx` and everything under `features/trade/`, and reads params with `parseTradeParams()`.
 */
export type TradeParams = {
  /** Solana mint address of the token to buy, e.g. the TSLAx mint. */
  mint: string
  /** Token symbol as shown to the user, e.g. "TSLAX". */
  symbol: string
  /** Token display name, e.g. "Tesla xStock". */
  name: string
  /** Issuer name, e.g. "xStocks". */
  issuer?: string
  /** CoinGecko RWA id of the underlying asset, e.g. "tesla". */
  rwaId?: string
  /** Reference price of the underlying in USD, used to show premium/discount at execution time. */
  referencePriceUsd?: number
  /** Pre-filled buy amount in USD, e.g. 5 from the Spot result sheet. */
  usd?: number
  /** `sell` opens the trade screen on the sell side; default buy. */
  side?: 'buy' | 'sell'
}

type RawParams = Record<string, string | string[] | undefined>

export function tradeHref(params: TradeParams): Href {
  return {
    pathname: '/trade',
    params: {
      mint: params.mint,
      symbol: params.symbol,
      name: params.name,
      issuer: params.issuer ?? '',
      rwaId: params.rwaId ?? '',
      ref: params.referencePriceUsd == null ? '' : String(params.referencePriceUsd),
      usd: params.usd == null ? '' : String(params.usd),
      side: params.side ?? '',
    },
  }
}

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? ''
}

const mintPattern = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/

export function parseTradeParams(raw: RawParams): TradeParams | null {
  const mint = first(raw.mint)
  const symbol = first(raw.symbol)
  if (!mintPattern.test(mint) || !symbol) return null
  const ref = Number(first(raw.ref))
  const usd = Number(first(raw.usd))
  return {
    mint,
    symbol,
    name: first(raw.name) || symbol,
    issuer: first(raw.issuer) || undefined,
    rwaId: first(raw.rwaId) || undefined,
    referencePriceUsd: first(raw.ref) && Number.isFinite(ref) && ref > 0 ? ref : undefined,
    usd: first(raw.usd) && Number.isFinite(usd) && usd > 0 ? usd : undefined,
    side: first(raw.side) === 'sell' ? 'sell' : undefined,
  }
}
