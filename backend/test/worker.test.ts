import { afterEach, describe, expect, it, vi } from 'vitest'
import { cacheControlFor } from '../src/cache-control'
import app from '../src/index'

const pass = { limit: async () => ({ success: true }) }
const block = { limit: async () => ({ success: false }) }
const context = { waitUntil() {}, passThroughOnException() {}, props: {} } as unknown as Parameters<typeof app.fetch>[2]
const env = { REQUEST_LIMIT: pass, VISION_LIMIT: pass, SWAP_LIMIT: pass }

function get(path: string, bindings: Record<string, unknown> = env) {
  return app.fetch(new Request('http://worker.local' + path), bindings, context)
}

afterEach(() => vi.unstubAllGlobals())

describe('cacheControlFor', () => {
  it('caches search and charts for 10 minutes', () => {
    expect(cacheControlFor('/v1/search', 200)).toBe('public, max-age=600, stale-while-revalidate=3600')
    expect(cacheControlFor('/v1/rwa/tesla/chart', 200)).toBe('public, max-age=600, stale-while-revalidate=3600')
  })
  it('caches prices for a minute', () => {
    for (const path of ['/v1/stock/tesla', '/v1/onchain/token/abc', '/v1/collection/prices']) {
      expect(cacheControlFor(path, 200)).toBe('public, max-age=60, stale-while-revalidate=300')
    }
  })
  it('caches the Phase 2 data routes per their freshness', () => {
    const q = (s: string) => new URLSearchParams(s)
    expect(cacheControlFor('/v1/onchain/token/abc/ohlcv', 200, q('range=1D'))).toBe('public, max-age=60')
    expect(cacheControlFor('/v1/onchain/token/abc/ohlcv', 200, q('range=3M'))).toBe('public, max-age=600')
    expect(cacheControlFor('/v1/onchain/token/abc/ohlcv', 200)).toBe('public, max-age=600')
    expect(cacheControlFor('/v1/onchain/token/abc/activity', 200)).toBe('public, max-age=30')
    expect(cacheControlFor('/v1/onchain/token/abc/holders', 200)).toBe('public, max-age=600')
    expect(cacheControlFor('/v1/wallet/abc/portfolio', 200)).toBe('public, max-age=60')
    expect(cacheControlFor('/v1/fx', 200)).toBe('public, max-age=600')
    expect(cacheControlFor('/v1/issuer', 200)).toBe('public, max-age=3600')
    expect(cacheControlFor('/v1/discover', 200)).toBe('public, max-age=60')
    expect(cacheControlFor('/v1/wallet/abc/portfolio', 502)).toBe('no-store')
  })

  it('never caches swaps, vision, health or errors', () => {
    for (const path of ['/v1/swap/quote', '/v1/swap/execute', '/v1/vision/identify', '/health', '/v1/unknown']) {
      expect(cacheControlFor(path, 200)).toBe('no-store')
    }
    expect(cacheControlFor('/v1/stock/tesla', 404)).toBe('no-store')
    expect(cacheControlFor('/v1/search', 429)).toBe('no-store')
  })
})

describe('Worker middleware', () => {
  it('sets no-store on health and on error responses', async () => {
    expect((await get('/health')).headers.get('Cache-Control')).toBe('no-store')
    const missing = await get('/v1/stock/%20')
    expect(missing.status).toBe(400)
    expect(missing.headers.get('Cache-Control')).toBe('no-store')
    const notFound = await get('/v1/nothing-here')
    expect(notFound.status).toBe(404)
    expect(notFound.headers.get('Cache-Control')).toBe('no-store')
  })

  it('applies the swap limit only to swap routes', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const limited = await get('/v1/swap/quote?inputMint=a&outputMint=b&usd=5', { ...env, SWAP_LIMIT: block })
    expect(limited.status).toBe(429)
    expect(limited.headers.get('Retry-After')).toBe('60')
    expect(limited.headers.get('Cache-Control')).toBe('no-store')
    expect(await limited.json()).toMatchObject({ error: { code: 'rate_limited' } })
    expect(fetchMock).not.toHaveBeenCalled()

    const search = await get('/v1/search?q=', { ...env, SWAP_LIMIT: block })
    expect(search.status).toBe(400)
  })
})
