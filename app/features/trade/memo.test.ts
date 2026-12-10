import { describe, expect, it } from 'vitest'
import { buildPaperSpotMemo, MAX_MEMO_BYTES } from './memo'

const mint = 'XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB'

describe('buildPaperSpotMemo', () => {
  it('builds the versioned memo payload', () => {
    expect(buildPaperSpotMemo({ symbol: 'TSLAx', mint, priceUsd: 352.8, unixTs: 1_797_000_000.9 })).toBe(
      `spotted:v1:paper:TSLAx:${mint}:352.800000:1797000000`,
    )
  })

  it('marks a missing price and strips separator characters from the symbol', () => {
    expect(buildPaperSpotMemo({ symbol: 'A:B C', mint, priceUsd: null, unixTs: 1 })).toBe(
      `spotted:v1:paper:ABC:${mint}:na:1`,
    )
  })

  it('stays under the memo program limit', () => {
    const memo = buildPaperSpotMemo({ symbol: 'X'.repeat(500), mint, priceUsd: 1e12, unixTs: 1e10 })
    expect(new TextEncoder().encode(memo).length).toBeLessThanOrEqual(MAX_MEMO_BYTES)
  })
})
