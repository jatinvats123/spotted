import { afterEach, describe, expect, it, vi } from 'vitest'
import { checkSellUsd, JUPITER_BASE, MAX_SELL_USD, PAY_TOKENS } from '../src/swap'
import info from './fixtures/token-info-full.json'
import order from './fixtures/jupiter-order.json'
import { request, stubUpstream } from './harness'

afterEach(() => vi.unstubAllGlobals())

const USDC = PAY_TOKENS[0].mint
const SKR = PAY_TOKENS[2].mint
const TSLAX = 'XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB'
const AAPLX = 'XsbEhLAtcf6HdfpFZ5xEMdqW8nfAvcsP5bdudRLJzJp'
const decimals = info.data.attributes.decimals

// The token metadata route returns name, symbol and decimals; the info fixture carries the same fields.
const tokenMeta = { data: { attributes: { name: info.data.attributes.name, symbol: info.data.attributes.symbol, decimals } } }
const prices = { data: { attributes: { token_prices: { [TSLAX]: '350', [USDC]: '1' }, h24_price_change_percentage: {} } } }

// Test-only sell order: the real buy fixture with input and output reversed.
const sellOrder = { ...order, inputMint: TSLAX, outputMint: USDC, inAmount: '1420663', outAmount: '4970000', otherAmountThreshold: '4945150', inUsdValue: 4.97, outUsdValue: 4.97, transaction: null }

function upstream(jupiter: (url: URL) => unknown = () => sellOrder) {
  return stubUpstream({
    [`/onchain/simple/networks/solana/token_price/${TSLAX},${USDC}`]: prices,
    ['/onchain/networks/solana/tokens/' + TSLAX]: tokenMeta,
    [JUPITER_BASE + '/order']: jupiter,
  })
}

describe('sell quotes', () => {
  it('quotes selling TSLAx for USDC sized in base units', async () => {
    let jupiterQuery: URLSearchParams | null = null
    upstream((url) => { jupiterQuery = url.searchParams; return sellOrder })
    // 0.01420663 TSLAx at $350 = $4.97
    const amount = (1_420_663n * 10n ** BigInt(decimals - 8)).toString()
    const { response, body } = await request(`/v1/swap/quote?inputMint=${TSLAX}&outputMint=${USDC}&amount=${amount}`)
    expect(response.status).toBe(200)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    expect(body).toMatchObject({ side: 'sell', inputMint: TSLAX, outputMint: USDC, outputSymbol: 'USDC', usd: 4.97, inputDecimals: decimals, outputDecimals: 6 })
    expect(jupiterQuery!.get('amount')).toBe(amount)
  })

  it('rejects a sell worth more than the maximum', async () => {
    upstream()
    const amount = (30n * 10n ** BigInt(decimals)).toString() // 30 × $350 = $10,500
    const { response, body } = await request(`/v1/swap/quote?inputMint=${TSLAX}&outputMint=${USDC}&amount=${amount}`)
    expect(response.status).toBe(400)
    expect(body).toMatchObject({ error: { code: 'invalid_amount' } })
  })

  it('rejects a sell of a token CoinGecko does not list', async () => {
    stubUpstream({ [`/onchain/simple/networks/solana/token_price/${AAPLX},${USDC}`]: prices })
    const { response, body } = await request(`/v1/swap/quote?inputMint=${AAPLX}&outputMint=${USDC}&amount=100000000`)
    expect(response.status).toBe(400)
    expect(body).toMatchObject({ error: { code: 'invalid_input_token' } })
  })

  it('rejects stock-to-stock, SKR-to-USDC and both sizes at once', async () => {
    const calls = stubUpstream({})
    for (const path of [
      `/v1/swap/quote?inputMint=${TSLAX}&outputMint=${AAPLX}&amount=100`,
      `/v1/swap/quote?inputMint=${SKR}&outputMint=${USDC}&amount=100`,
    ]) {
      const { response, body } = await request(path)
      expect(response.status).toBe(400)
      expect(body).toMatchObject({ error: { code: 'invalid_pair' } })
    }
    const both = await request(`/v1/swap/quote?inputMint=${TSLAX}&outputMint=${USDC}&amount=100&usd=5`)
    expect(both.body).toMatchObject({ error: { code: 'invalid_amount' } })
    expect(calls).toEqual([])
  })

  it('bounds sell USD', () => {
    expect(() => checkSellUsd(0.99)).toThrow()
    expect(() => checkSellUsd(MAX_SELL_USD + 0.01)).toThrow()
    expect(() => checkSellUsd(1)).not.toThrow()
    expect(() => checkSellUsd(MAX_SELL_USD)).not.toThrow()
  })
})

describe('buy quotes still work', () => {
  it('quotes a $5 USDC buy', async () => {
    stubUpstream({
      [`/onchain/simple/networks/solana/token_price/${USDC},${TSLAX}`]: prices,
      ['/onchain/networks/solana/tokens/' + TSLAX]: tokenMeta,
      [JUPITER_BASE + '/order']: { ...order, transaction: null },
    })
    const { response, body } = await request(`/v1/swap/quote?inputMint=${USDC}&outputMint=${TSLAX}&usd=5`)
    expect(response.status).toBe(200)
    expect(body).toMatchObject({ side: 'buy', usd: 5, outputSymbol: info.data.attributes.symbol })
  })
})
