import { describe, expect, it } from 'vitest'
import { ApiError, type createCoinGecko } from '../src/coingecko'
import { buildStock } from '../src/stock'
import fixture from './fixtures/tesla.json'

const xstockMint = 'XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB'

// Test-only stand-ins for the RWA detail and market endpoints the fixture file does not capture.
const responses: Record<string, unknown> = {
  '/rwas/tesla?tokens=true': {
    id: 'tesla', name: 'Tesla', symbol: 'tsla', asset_type: 'stock',
    tokens: [
      { id: 'tesla-xstock', name: 'Tesla xStock', symbol: 'tslax', platforms: { solana: xstockMint }, issuer_details: { name: 'xStocks' } },
      { id: 'tesla-ethereum-only', name: 'Tesla Ethereum Only', symbol: 'tslae', platforms: { ethereum: '0xabc' }, issuer_details: { name: 'Other' } },
    ],
  },
  '/rwas/markets?ids=tesla': [{ id: 'tesla', name: 'Tesla', symbol: 'tsla', asset_type: 'stock', tokenized_market_data: { current_price: 349.8 } }],
  '/coins/markets?vs_currency=usd&ids=tesla-xstock%2Ctesla-ethereum-only&per_page=250': [
    { id: 'tesla-xstock', image: 'https://example.test/tslax.png', current_price: 350, price_change_percentage_24h: -1 },
    { id: 'tesla-ethereum-only', image: null, current_price: 351.5, price_change_percentage_24h: 0.5 },
  ],
  ['/onchain/simple/networks/solana/token_price/' + xstockMint + '?include_24hr_price_change=true']: fixture.xstockPrice,
  ['/onchain/networks/solana/tokens/' + xstockMint + '/info']: fixture.xstockInfo,
  ['/onchain/networks/solana/tokens/' + xstockMint + '/pools']: fixture.xstockPools,
}

const get: ReturnType<typeof createCoinGecko> = async (path, schema) => {
  if (!(path in responses)) throw new Error('Unexpected request ' + path)
  return schema.parse(responses[path])
}

describe('buildStock', () => {
  it('returns the normalized stock shape from CoinGecko responses', async () => {
    const stock = await buildStock(get, 'tesla')
    expect(stock).toMatchObject({ company: 'Tesla', ticker: 'TSLA', referencePrice: 349.8, referencePriceKind: 'tokenized_market' })
    expect(stock.versions).toHaveLength(2)
    const [solana, other] = stock.versions
    expect(solana).toMatchObject({
      rwaId: 'tesla', tokenId: 'tesla-xstock', issuer: 'xStocks', symbol: 'TSLAX', solanaMint: xstockMint,
      priceSource: 'geckoterminal', image: 'https://example.test/tslax.png', holders: 70982,
      liquidityUsd: 1902368.2181,
    })
    expect(solana.priceUsd).toBeCloseTo(348.6612, 3)
    expect(solana.change24h).toBeCloseTo(-2.9314, 3)
    expect(solana.gtScore).toBeCloseTo(79.22, 2)
    expect(other).toMatchObject({ solanaMint: null, priceUsd: 351.5, priceSource: 'coingecko', change24h: 0.5, liquidityUsd: null })
  })

  it('reports a missing stock as stock_not_found', async () => {
    const empty: ReturnType<typeof createCoinGecko> = async (path, schema) => {
      if (path.startsWith('/rwas/')) throw new ApiError(404, 'not_found', 'No market data was found.')
      return schema.parse({ rwas: [], coins: [] })
    }
    await expect(buildStock(empty, 'zzzz')).rejects.toMatchObject({ status: 404, code: 'stock_not_found' })
  })
})
