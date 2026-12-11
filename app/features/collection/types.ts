export type SpotKind = 'scan' | 'paper' | 'buy'
export type SpotStatus = 'pending' | 'confirmed' | 'failed'

export type SpotAlert = {
  /** Notify when the price moves this many percent away from the spotted price. */
  thresholdPct: number
  firedAt?: number
  firedDirection?: 'up' | 'down'
}

/** One thing the user spotted (scanned), paper-spotted on devnet, or bought on mainnet. */
export type SpotRecord = {
  id: string
  kind: SpotKind
  symbol: string
  name: string
  /** Solana mint used for prices, or null for a recognized stock without a known Solana token. */
  mint: string | null
  rwaId?: string
  company?: string
  ticker?: string
  issuer?: string
  /** USD price when spotted; the baseline for "since you spotted". */
  priceUsd: number | null
  ts: number
  signature?: string
  status?: SpotStatus
  cluster?: 'solana:devnet' | 'solana:mainnet'
  /** Token amount received, for buys. */
  amount?: number
  alert?: SpotAlert
}

export type NewSpot = Omit<SpotRecord, 'id' | 'ts' | 'alert'> & { ts?: number }

export type LivePrice = { priceUsd: number | null; change24h: number | null }
export type LivePrices = Record<string, LivePrice>
