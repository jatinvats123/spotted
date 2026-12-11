import { describe, expect, it } from 'vitest'
import { MIN_SOLANA_LIQUIDITY_USD, recommend } from './recommend'
import type { StockVersion } from '@/services/market-api'

const version: StockVersion = {
  rwaId: 'tesla',
  tokenId: 'tesla-xstock',
  issuer: 'xStocks',
  symbol: 'TSLAX',
  name: 'Tesla xStock',
  image: null,
  solanaMint: 'XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB',
  priceUsd: 400,
  priceSource: 'geckoterminal',
  change24h: null,
  liquidityUsd: 1_900_000,
  volume24hUsd: null,
  gtScore: 79,
  holders: null,
  premiumPct: null,
  verdict: null,
}

describe('Solana stock recommendations', () => {
  it('ranks buyable versions by liquidity, premium and GT score', () => {
    const first: StockVersion = { ...version, premiumPct: 0.05 }
    const second: StockVersion = { ...version, tokenId: 'other', priceUsd: 410, liquidityUsd: 3_000_000, gtScore: 85, premiumPct: 2.5 }
    const result = recommend([second, first], 'perp_index')
    expect(result.best?.version).toEqual(first)
    expect(result.best?.score).toBeCloseTo((0.5 * Math.log10(1_900_000)) / 7 + 0.3 * (1 - 0.05 / 2) + 0.2 * 0.79)
    expect(result.ranked).toHaveLength(2)
    expect(result.reasons).toEqual(['Solana pool liquidity · $1,900,000.00', 'Within 0.1% of the perp index', 'GT Score 79'])
  })

  it('words the premium against the reference the server used', () => {
    const above = recommend([{ ...version, premiumPct: 0.42 }], 'perp_index')
    expect(above.reasons).toEqual(['Deepest Solana pool · $1,900,000.00', '0.42% above the perp index', 'GT Score 79'])
    const below = recommend([{ ...version, premiumPct: -1.234 }], 'tokenized_market')
    expect(below.reasons[1]).toBe('1.23% below the tokenized market price')
  })

  it('requires a mint, positive price and at least $25,000 of liquidity', () => {
    const result = recommend(
      [
        { ...version, tokenId: 'missing-mint', solanaMint: null },
        { ...version, tokenId: 'missing-price', priceUsd: null },
        { ...version, tokenId: 'too-thin', liquidityUsd: MIN_SOLANA_LIQUIDITY_USD - 1 },
      ],
      'perp_index',
    )
    expect(result).toEqual({ best: null, ranked: [], reasons: [] })
    expect(recommend([{ ...version, liquidityUsd: MIN_SOLANA_LIQUIDITY_USD }], 'perp_index').best).not.toBeNull()
  })

  it('uses neutral weights when reference and GT data are unavailable', () => {
    const result = recommend([{ ...version, liquidityUsd: 10_000_000, gtScore: null }], null)
    expect(result.best?.premiumPct).toBeNull()
    expect(result.best?.score).toBeCloseTo(0.75)
    expect(result.reasons).toEqual(['Deepest Solana pool · $10,000,000.00'])
  })
})
