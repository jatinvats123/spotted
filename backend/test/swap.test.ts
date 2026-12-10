import { describe, expect, it } from 'vitest'
import { ApiError } from '../src/coingecko'
import order from './fixtures/jupiter-order.json'
import {
  baseUnitsToNumber, DEFAULT_SLIPPAGE_BPS, MAX_SLIPPAGE_BPS, MIN_SLIPPAGE_BPS, normalizeOrder, orderSchema,
  parseQuoteRequest, PAY_TOKENS, pickPrice, usdToBaseUnits,
} from '../src/swap'

const USDC = PAY_TOKENS[0].mint
const SOL = PAY_TOKENS[1].mint
const SKR = PAY_TOKENS[2].mint
const TSLAX = 'XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB'
const AAPLX = 'XsbEhLAtcf6HdfpFZ5xEMdqW8nfAvcsP5bdudRLJzJp'
const wallet = '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM'

function errorCode(fn: () => unknown) {
  try {
    fn()
  } catch (error) {
    if (error instanceof ApiError) return error.code
    throw error
  }
  return null
}

describe('parseQuoteRequest', () => {
  it('accepts an allowlisted pay token and defaults slippage', () => {
    expect(parseQuoteRequest({ inputMint: USDC, outputMint: TSLAX, usd: '5' })).toEqual({
      side: 'buy', inputMint: USDC, outputMint: TSLAX, usd: 5, taker: undefined, slippageBps: DEFAULT_SLIPPAGE_BPS,
    })
  })

  it('rejects pairs that are neither a buy nor a sell', () => {
    expect(errorCode(() => parseQuoteRequest({ inputMint: USDC, outputMint: SOL, usd: '5' }))).toBe('invalid_pair')
    expect(errorCode(() => parseQuoteRequest({ inputMint: TSLAX, outputMint: AAPLX, amount: '100' }))).toBe('invalid_pair')
    expect(errorCode(() => parseQuoteRequest({ inputMint: SKR, outputMint: USDC, amount: '100' }))).toBe('invalid_pair')
    expect(errorCode(() => parseQuoteRequest({ inputMint: TSLAX, outputMint: SKR, amount: '100' }))).toBe('invalid_pair')
  })

  it('rejects invalid mints', () => {
    expect(errorCode(() => parseQuoteRequest({ inputMint: USDC, outputMint: 'not-a-mint', usd: '5' }))).toBe('invalid_output_token')
    expect(errorCode(() => parseQuoteRequest({ inputMint: 'bad', outputMint: USDC, amount: '5' }))).toBe('invalid_input_token')
  })

  it('parses a sell sized in base units', () => {
    expect(parseQuoteRequest({ inputMint: TSLAX, outputMint: USDC, amount: '01420663' })).toMatchObject({
      side: 'sell', inputMint: TSLAX, outputMint: USDC, amount: '1420663',
    })
    expect(parseQuoteRequest({ inputMint: TSLAX, outputMint: SOL, amount: '5' }).side).toBe('sell')
  })

  it('requires exactly one of usd and amount', () => {
    expect(errorCode(() => parseQuoteRequest({ inputMint: TSLAX, outputMint: USDC, amount: '100', usd: '5' }))).toBe('invalid_amount')
    expect(errorCode(() => parseQuoteRequest({ inputMint: USDC, outputMint: TSLAX, amount: '100', usd: '5' }))).toBe('invalid_amount')
    expect(errorCode(() => parseQuoteRequest({ inputMint: TSLAX, outputMint: USDC }))).toBe('invalid_amount')
    expect(errorCode(() => parseQuoteRequest({ inputMint: TSLAX, outputMint: USDC, amount: '1.5' }))).toBe('invalid_amount')
    expect(errorCode(() => parseQuoteRequest({ inputMint: TSLAX, outputMint: USDC, amount: '0' }))).toBe('invalid_amount')
    expect(errorCode(() => parseQuoteRequest({ inputMint: USDC, outputMint: TSLAX, amount: '100' }))).toBe('invalid_amount')
  })

  it('bounds the USD amount', () => {
    expect(errorCode(() => parseQuoteRequest({ inputMint: USDC, outputMint: TSLAX, usd: '0.5' }))).toBe('invalid_amount')
    expect(errorCode(() => parseQuoteRequest({ inputMint: USDC, outputMint: TSLAX, usd: '10000' }))).toBe('invalid_amount')
    expect(errorCode(() => parseQuoteRequest({ inputMint: USDC, outputMint: TSLAX, usd: 'abc' }))).toBe('invalid_amount')
  })

  it('clamps slippage and validates the wallet', () => {
    expect(parseQuoteRequest({ inputMint: USDC, outputMint: TSLAX, usd: '5', slippageBps: '1' }).slippageBps).toBe(MIN_SLIPPAGE_BPS)
    expect(parseQuoteRequest({ inputMint: USDC, outputMint: TSLAX, usd: '5', slippageBps: '5000' }).slippageBps).toBe(MAX_SLIPPAGE_BPS)
    expect(parseQuoteRequest({ inputMint: USDC, outputMint: TSLAX, usd: '5', taker: wallet }).taker).toBe(wallet)
    expect(errorCode(() => parseQuoteRequest({ inputMint: USDC, outputMint: TSLAX, usd: '5', taker: 'bad' }))).toBe('invalid_wallet')
  })
})

describe('amount helpers', () => {
  it('sizes trades in base units without rounding up', () => {
    expect(usdToBaseUnits(5, 1, 6)).toBe(5_000_000n)
    expect(usdToBaseUnits(10, 60.0379, 9)).toBe(166_561_455n)
    expect(usdToBaseUnits(5, 0, 6)).toBe(0n)
  })

  it('reads base units back as numbers', () => {
    expect(baseUnitsToNumber('1420663', 8)).toBeCloseTo(0.01420663, 10)
    expect(baseUnitsToNumber('5000000', 6)).toBe(5)
  })

  it('picks positive prices only', () => {
    const prices = { data: { attributes: { token_prices: { [SOL]: 60, [USDC]: 0 }, h24_price_change_percentage: {} } } }
    expect(pickPrice(prices, SOL)).toBe(60)
    expect(pickPrice(prices, USDC)).toBeNull()
    expect(pickPrice(undefined, SOL)).toBeNull()
  })
})

describe('normalizeOrder', () => {
  const request = { side: 'buy' as const, inputMint: USDC, outputMint: TSLAX, usd: 5, slippageBps: 50 }
  const ctx = { request, inputDecimals: 6, outputDecimals: 8, outputSymbol: 'TSLAx', inputPriceUsd: 1, outputPriceUsd: 351.1 }

  it('normalizes a real Jupiter V2 order', () => {
    const quote = normalizeOrder(orderSchema.parse(order), ctx)
    expect(quote.outAmount).toBe('1420663')
    expect(quote.minOutAmount).toBe('1413559')
    expect(quote.router).toBe('metis')
    expect(quote.route.length).toBeGreaterThan(0)
    expect(quote.priceImpactPct).toBeCloseTo(-0.118, 2)
    expect(quote.transaction).toBeNull()
    expect(quote.error).toBeNull()
    expect(quote.pricing.executionPriceUsd).toBeCloseTo(order.inUsdValue / 0.01420663, 6)
  })

  it('maps Jupiter balance errors and drops the transaction', () => {
    const quote = normalizeOrder(orderSchema.parse({ ...order, transaction: 'AQID', errorCode: 1, errorMessage: 'Insufficient funds' }), ctx)
    expect(quote.error?.code).toBe('insufficient_funds')
    expect(quote.transaction).toBeNull()
  })

  it('treats an empty transaction string as no transaction', () => {
    expect(normalizeOrder(orderSchema.parse({ ...order, transaction: '' }), ctx).transaction).toBeNull()
  })

  it('throws no_route when Jupiter has no output', () => {
    expect(errorCode(() => normalizeOrder(orderSchema.parse({ ...order, outAmount: '0' }), ctx))).toBe('no_route')
  })
})
