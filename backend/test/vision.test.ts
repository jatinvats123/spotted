import { afterEach, describe, expect, it, vi } from 'vitest'
import app from '../src/index'
import type { createCoinGecko } from '../src/coingecko'
import { matchIdentification, parseGeminiResponse, pickStock, validatePhoto } from '../src/vision'

const brandResult = {
  kind: 'stock', brand: 'Starbucks', company: 'Starbucks Corporation', ticker: 'SBUX',
  commodity: null, cryptoSymbol: null, confidence: 'high', reason: 'The Starbucks logo is visible.',
} as const
const geminiResult = {
  candidates: [{
    finishReason: 'STOP',
    content: { parts: [{ text: 'Internal reasoning', thought: true }, { text: JSON.stringify(brandResult) }] },
  }],
}
const photo = { mediaType: 'image/jpeg', image: '/9j/2Q==' }
const passLimit = { limit: async () => ({ success: true }) }
const env = { REQUEST_LIMIT: passLimit, VISION_LIMIT: passLimit, GEMINI_API_KEY: 'test-key', COINGECKO_API_KEY: 'test-market-key' }
const context = { waitUntil() {}, passThroughOnException() {}, props: {} } as unknown as Parameters<typeof app.fetch>[2]

function post(body: unknown, bindings = env) {
  return app.fetch(new Request('http://worker.local/v1/vision/identify', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  }), bindings, context)
}

afterEach(() => vi.unstubAllGlobals())

describe('photo validation', () => {
  it('accepts a bare base64 JPEG', () => {
    expect(validatePhoto(photo)).toEqual(photo)
  })

  it('rejects invalid MIME, data URLs, other formats and oversized images', () => {
    expect(() => validatePhoto({ ...photo, mediaType: 'image/png' })).toThrow('JPEG')
    expect(() => validatePhoto({ ...photo, image: 'data:image/jpeg;base64,' + photo.image })).toThrow('JPEG')
    expect(() => validatePhoto({ ...photo, image: 'aGVsbG8=' })).toThrow('JPEG')
    expect(() => validatePhoto({ ...photo, image: '/9j/' + 'AAAA'.repeat(524_288) })).toThrow('1.5 MB')
  })
})

describe('Gemini structured output', () => {
  it('extracts only the final parts and validates the schema', () => {
    expect(parseGeminiResponse(geminiResult)).toEqual(brandResult)
    expect(() => parseGeminiResponse({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: '{}' }] } }] }))
      .toThrow('unreadable')
  })

  it('turns Gemini refusals at either stage into unknown results', () => {
    for (const refusal of [
      { promptFeedback: { blockReason: 'SAFETY' } },
      { candidates: [{ finishReason: 'PROHIBITED_CONTENT' }] },
    ]) {
      expect(parseGeminiResponse(refusal)).toMatchObject({ kind: 'unknown', confidence: 'low' })
    }
  })
})

describe('CoinGecko matching', () => {
  it('prefers an exact ticker, normalizes corporate suffixes and declines unrelated hits', () => {
    const stock = { id: 'starbucks', company: 'Starbucks', ticker: 'SBUX' }
    const unrelated = { id: 'sb-financial', company: 'SB Financial Group', ticker: 'SBFG' }
    expect(pickStock([unrelated, stock], brandResult.ticker, brandResult.company).match)
      .toEqual({ type: 'stock', ...stock })
    expect(pickStock([stock], null, brandResult.company).match).toMatchObject({ id: 'starbucks' })
    expect(pickStock([unrelated], brandResult.ticker, brandResult.company).match).toBeNull()
  })

  it('falls back from ticker to company and excludes non-stock assets', async () => {
    const queries: string[] = []
    const get: ReturnType<typeof createCoinGecko> = async (path, schema) => {
      queries.push(path)
      return schema.parse({
        rwas: path.includes('SBUX') ? [
          { id: 'fund', name: 'Starbucks Fund', symbol: 'SBUX', asset_type: 'etf' },
        ] : [{ id: 'starbucks', name: 'Starbucks', symbol: 'SBUX', asset_type: 'stock' }],
        coins: [],
      })
    }
    expect((await matchIdentification(brandResult, get)).match).toMatchObject({ id: 'starbucks', type: 'stock' })
    expect(queries).toEqual(['/search?query=SBUX', '/search?query=Starbucks%20Corporation'])
  })

  it('resolves an exact crypto symbol to its verified Solana mint', async () => {
    const mint = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'
    const get: ReturnType<typeof createCoinGecko> = async (path, schema) =>
      schema.parse(path.startsWith('/search')
        ? { rwas: [], coins: [{ id: 'bonk', name: 'Bonk', symbol: 'bonk' }] }
        : { platforms: { solana: mint } })
    const identification = { ...brandResult, kind: 'crypto', cryptoSymbol: 'BONK' } as const
    expect((await matchIdentification(identification, get)).match).toMatchObject({ type: 'coin', id: 'bonk', solanaMint: mint })
  })
})

describe('vision Worker route', () => {
  function multiResponse(items: unknown[]) {
    return Response.json({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify({ items }) }] } }] })
  }

  it('populates both the top-level match and a bounded detection for a single brand', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(multiResponse([{ ...brandResult, box_2d: [100, 200, 700, 600] }]))
      .mockResolvedValueOnce(Response.json({
        rwas: [{ id: 'starbucks', name: 'Starbucks Corporation', symbol: 'SBUX', asset_type: 'stock' }], coins: [],
      }))
    vi.stubGlobal('fetch', fetchMock)
    vi.stubGlobal('caches', { default: { match: async () => undefined, put: async () => undefined } })
    const response = await post({ ...photo, multi: true })
    expect(response.status).toBe(200)
    const match = { type: 'stock', id: 'starbucks' }
    expect(await response.json()).toMatchObject({ match, identification: brandResult, items: [{
      identification: brandResult, match, alternatives: [], box: { x: 0.2, y: 0.1, w: 0.4, h: 0.6 },
    }] })
  })

  it('sorts three recognitions by confidence and preserves items without boxes', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(multiResponse([
      { ...brandResult, brand: 'First', kind: 'unknown', confidence: 'low' },
      { ...brandResult, brand: 'Second', kind: 'unknown', confidence: 'high', box_2d: [0, 0, 500, 300] },
      { ...brandResult, brand: 'Third', kind: 'unknown', confidence: 'medium', box_2d: null },
    ])))
    const response = await post({ ...photo, multi: true })
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ identification: { brand: 'Second' }, items: [
      { identification: { brand: 'Second' }, box: { x: 0, y: 0, w: 0.3, h: 0.5 } },
      { identification: { brand: 'Third' }, box: null },
      { identification: { brand: 'First' }, box: null },
    ] })
  })

  it('retries Gemini once on 502 and returns the successful response', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 502 }))
      .mockResolvedValueOnce(Response.json({ promptFeedback: { blockReason: 'SAFETY' } }))
    vi.stubGlobal('fetch', fetchMock)
    const response = await post(photo)
    expect(response.status).toBe(200)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock.mock.calls[0]?.[1].body).toBe(fetchMock.mock.calls[1]?.[1].body)
  })

  it('returns vision_busy after both Gemini requests fail', async () => {
    const fetchMock = vi.fn().mockImplementation(async () => new Response(null, { status: 502 }))
    vi.stubGlobal('fetch', fetchMock)
    const response = await post(photo)
    expect(response.status).toBe(503)
    expect(await response.json()).toMatchObject({ error: { code: 'vision_busy', message: 'Photo recognition is busy. Try again in a moment.' } })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('applies the vision limit before contacting Gemini', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const response = await post(photo, { ...env, VISION_LIMIT: { limit: async () => ({ success: false }) } })
    expect(response.status).toBe(429)
    expect(response.headers.get('Retry-After')).toBe('60')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('returns the API error shape for invalid photos', async () => {
    const response = await post({ ...photo, image: 'bad' })
    expect(response.status).toBe(400)
    expect(await response.json()).toMatchObject({ error: { code: 'invalid_photo' } })
  })

  it('sends the JPEG and JSON schema to Gemini and returns an intelligible refusal', async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ promptFeedback: { blockReason: 'SAFETY' } }))
    vi.stubGlobal('fetch', fetchMock)
    const response = await post(photo)
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ identification: { kind: 'unknown' }, match: null, alternatives: [] })
    const [url, request] = fetchMock.mock.calls[0]
    expect(url).toContain('gemini-3.5-flash-lite:generateContent')
    expect(request.headers['x-goog-api-key']).toBe('test-key')
    expect(JSON.parse(request.body)).toMatchObject({
      contents: [{ parts: [{ inlineData: { data: photo.image, mimeType: photo.mediaType } }, expect.any(Object)] }],
      generationConfig: {
        responseMimeType: 'application/json',
        responseJsonSchema: { type: 'object' },
        thinkingConfig: { thinkingLevel: 'MINIMAL' },
      },
    })
  })
})
