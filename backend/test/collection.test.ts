import { describe, expect, it } from 'vitest'
import { ApiError, priceSchema } from '../src/coingecko'
import { MAX_COLLECTION_MINTS, normalizePrices, parseMints } from '../src/collection'
import fixture from './fixtures/collection-prices.json'

const TSLAX = 'XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB'
const SKR = 'SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3'
const MISSING = 'So11111111111111111111111111111111111111112'

function code(fn: () => unknown) {
  try {
    fn()
  } catch (error) {
    if (error instanceof ApiError) return error.code
    throw error
  }
  return null
}

describe('parseMints', () => {
  it('splits, trims and de-duplicates', () => {
    expect(parseMints(` ${TSLAX},${SKR},${TSLAX} `)).toEqual([TSLAX, SKR])
  })

  it('rejects empty, invalid and oversized lists', () => {
    expect(code(() => parseMints(undefined))).toBe('invalid_mints')
    expect(code(() => parseMints('nope'))).toBe('invalid_mints')
    const many = Array.from({ length: MAX_COLLECTION_MINTS + 1 }, (_, i) => TSLAX.slice(0, -2) + String(i).padStart(2, 'A'))
    expect(code(() => parseMints(many.join(',')))).toBe('invalid_mints')
  })
})

describe('normalizePrices', () => {
  it('maps CoinGecko onchain prices and keeps unknown mints as null', () => {
    const prices = normalizePrices([TSLAX, SKR, MISSING], priceSchema.parse(fixture))
    expect(prices[TSLAX].priceUsd).toBeGreaterThan(1)
    expect(prices[TSLAX].change24h).not.toBeNull()
    expect(prices[SKR].priceUsd).toBeGreaterThan(0)
    expect(prices[MISSING]).toEqual({ priceUsd: null, change24h: null })
  })

  it('handles a missing response', () => {
    expect(normalizePrices([TSLAX], undefined)).toEqual({ [TSLAX]: { priceUsd: null, change24h: null } })
  })
})
