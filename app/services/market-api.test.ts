import { afterEach, describe, expect, it, vi } from 'vitest'
import { marketRequest } from './market-api'

afterEach(() => vi.unstubAllGlobals())

describe('marketRequest', () => {
  it('gives a connection message when Android cannot reach the Worker', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('fetch failed: java.net.UnknownHostException')))

    await expect(marketRequest('/health', new AbortController().signal)).rejects.toMatchObject({
      name: 'MarketError',
      message: 'Could not reach Spotted. Check your connection.',
      status: 0,
    })
  })

  it('preserves an aborted request', async () => {
    const request = new AbortController()
    const aborted = new Error('Aborted', { cause: 'navigation' })
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(aborted))
    request.abort()

    await expect(marketRequest('/health', request.signal)).rejects.toBe(aborted)
  })

  it('preserves the Worker status and message', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      status: 429,
      json: async () => ({ error: { message: 'Try again in a minute.' } }),
    }))

    await expect(marketRequest('/health', new AbortController().signal)).rejects.toMatchObject({
      message: 'Try again in a minute.',
      status: 429,
    })
  })
})
