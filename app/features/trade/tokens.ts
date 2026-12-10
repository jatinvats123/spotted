/** Tokens a user can pay with when buying. Mints and decimals verified on mainnet (Dec 2026). */
export type PayToken = {
  symbol: 'USDC' | 'SOL' | 'SKR'
  name: string
  mint: string
  decimals: number
  /** True when the token is a USD stablecoin, so 1 token ≈ $1 without a price lookup. */
  stable: boolean
}

export const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
export const WSOL_MINT = 'So11111111111111111111111111111111111111112'
export const SKR_MINT = 'SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3'

export const PAY_TOKENS: readonly PayToken[] = [
  { symbol: 'USDC', name: 'USD Coin', mint: USDC_MINT, decimals: 6, stable: true },
  { symbol: 'SOL', name: 'Solana', mint: WSOL_MINT, decimals: 9, stable: false },
  { symbol: 'SKR', name: 'Seeker', mint: SKR_MINT, decimals: 6, stable: false },
]

export const USD_PRESETS = [1, 5, 10, 25] as const

/** Keep SOL back for fees and token-account rent when paying with SOL. */
export const SOL_FEE_RESERVE = 0.01
