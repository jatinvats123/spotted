/** The Memo program accepts up to 566 bytes per instruction. */
export const MAX_MEMO_BYTES = 566

export type PaperSpotInput = {
  symbol: string
  mint: string
  priceUsd: number | null
  unixTs: number
}

/** Record shape returned after a confirmed paper spot, for the Phase 4 collection to store. */
export type PaperSpot = PaperSpotInput & {
  signature: string
  cluster: 'solana:devnet'
}

/** `spotted:v1:paper:{symbol}:{mint}:{priceUsd}:{unixTs}` */
export function buildPaperSpotMemo({ symbol, mint, priceUsd, unixTs }: PaperSpotInput): string {
  const safeSymbol = symbol.replace(/[^A-Za-z0-9._-]/g, '').slice(0, 16) || 'UNKNOWN'
  const price = priceUsd !== null && Number.isFinite(priceUsd) && priceUsd > 0 ? priceUsd.toFixed(6) : 'na'
  const memo = `spotted:v1:paper:${safeSymbol}:${mint}:${price}:${Math.floor(unixTs)}`
  if (new TextEncoder().encode(memo).length > MAX_MEMO_BYTES) throw new Error('Memo is too long')
  return memo
}
