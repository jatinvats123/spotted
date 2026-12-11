import { describe, expect, it } from 'vitest'
import { MIN_SOLANA_LIQUIDITY_USD, premiumPercent, recommend } from './recommend'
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
    const second: StockVersion = { ...version, tokenId: 'other', priceUsd: 410, liquidityUsd: 3_000_000, gtScore: 85 }
    const result = recommend([second, version], 400)
    expect(result.best?.version).toEqual(version)
    expect(result.best?.score).toBeCloseTo((0.5 * Math.log10(1_900_000)) / 7 + 0.3 + 0.2 * 0.79)
    expect(result.ranked).toHaveLength(2)
    expect(result.reasons).toContain('Within 0.1% of the market reference')
    expect(result.reasons).toContain('GT Score 79')
  })

  it('requires a mint, positive price and at least $25,000 of liquidity', () => {
    const result = recommend(
      [
        { ...version, tokenId: 'missing-mint', solanaMint: null },
        { ...version, tokenId: 'missing-price', priceUsd: null },
        { ...version, tokenId: 'too-thin', liquidityUsd: MIN_SOLANA_LIQUIDITY_USD - 1 },
      ],
      400,
    )
    expect(result).toEqual({ best: null, ranked: [], reasons: [] })
    expect(recommend([{ ...version, liquidityUsd: MIN_SOLANA_LIQUIDITY_USD }], 400).best).not.toBeNull()
  })

  it('uses neutral weights when reference and GT data are unavailable', () => {
    const result = recommend([{ ...version, liquidityUsd: 10_000_000, gtScore: null }], null)
    expect(result.best?.premiumPct).toBeNull()
    expect(result.best?.score).toBeCloseTo(0.75)
    expect(premiumPercent(398, 400)).toBe(-0.5)
    expect(premiumPercent(400, 0)).toBeNull()
  })
})
