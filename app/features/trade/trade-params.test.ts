import { describe, expect, it } from 'vitest'
import { parseTradeParams, tradeHref } from './trade-params'

const mint = 'XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB'

describe('trade params contract', () => {
  it('round-trips through tradeHref', () => {
    const href = tradeHref({ mint, symbol: 'TSLAX', name: 'Tesla xStock', issuer: 'xStocks', rwaId: 'tesla', referencePriceUsd: 352.29, usd: 5, side: 'sell' })
    if (typeof href === 'string') throw new Error('expected an object href')
    expect(href.pathname).toBe('/trade')
    expect(parseTradeParams(href.params as Record<string, string>)).toEqual({
      mint, symbol: 'TSLAX', name: 'Tesla xStock', issuer: 'xStocks', rwaId: 'tesla', referencePriceUsd: 352.29, usd: 5, side: 'sell',
    })
  })

  it('rejects a missing or invalid mint', () => {
    expect(parseTradeParams({ mint: 'not-a-mint', symbol: 'TSLAX' })).toBeNull()
    expect(parseTradeParams({ symbol: 'TSLAX' })).toBeNull()
  })

  it('accepts a sell link with only the mint', () => {
    expect(parseTradeParams({ mint, side: 'sell' })).toMatchObject({ mint, side: 'sell' })
    expect(parseTradeParams({ mint })).toBeNull()
  })

  it('ignores a non-positive usd amount', () => {
    expect(parseTradeParams({ mint, symbol: 'TSLAX', usd: '-3' })?.usd).toBeUndefined()
    expect(parseTradeParams({ mint, symbol: 'TSLAX', usd: 'abc' })?.usd).toBeUndefined()
  })

  it('drops empty optional fields', () => {
    expect(parseTradeParams({ mint, symbol: 'TSLAX', issuer: '', rwaId: '', ref: '' })).toEqual({
      mint, symbol: 'TSLAX', name: 'TSLAX', issuer: undefined, rwaId: undefined, referencePriceUsd: undefined, usd: undefined, side: undefined,
    })
  })
})
