import { afterEach, expect, it, vi } from 'vitest'
import { makeEnv, request } from './harness'

const sig = '3yKE3AbmKhuLGv9CfXXgMwnAdscrPLAzEXfJvSXwzTi51wjdZUYbftNN9DHV9hCKpMo5PPQsQVmHtYJjFWvx9FE7'
const path = `/v1/solana/signature/${sig}`

afterEach(() => vi.unstubAllGlobals())

it('validates signature and cluster before calling RPC', async () => {
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  expect((await request('/v1/solana/signature/invalid?cluster=devnet')).response.status).toBe(400)
  expect((await request(`${path}?cluster=testnet`)).response.status).toBe(400)
  expect(fetch).not.toHaveBeenCalled()
})

it('looks up a devnet transaction with history search and no caching', async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json({ result: { value: [{ confirmationStatus: 'finalized', err: null }] } }))
  vi.stubGlobal('fetch', fetch)
  const result = await request(`${path}?cluster=devnet`)
  expect(result.response.headers.get('cache-control')).toBe('no-store')
  expect(result.body).toEqual({ status: 'finalized', err: null })
  expect(fetch.mock.calls[0]?.[0]).toBe('https://api.devnet.solana.com')
  expect(JSON.parse(fetch.mock.calls[0]?.[1].body)).toMatchObject({
    method: 'getSignatureStatuses', params: [[sig], { searchTransactionHistory: true }],
  })
})

it('reports failed and unknown status using the configured mainnet RPC', async () => {
  const err = { InstructionError: [0, 'InvalidArgument'] }
  const fetch = vi.fn()
    .mockResolvedValueOnce(Response.json({ result: { value: [{ confirmationStatus: 'confirmed', err }] } }))
    .mockResolvedValueOnce(Response.json({ result: { value: [null] } }))
    .mockResolvedValueOnce(Response.json({ error: { code: -32000 } }))
  vi.stubGlobal('fetch', fetch)
  const env = { ...makeEnv(), MAINNET_RPC_URL: 'https://rpc.example.com' }
  expect((await request(`${path}?cluster=mainnet`, env)).body).toEqual({ status: 'failed', err })
  expect((await request(`${path}?cluster=mainnet`, env)).body).toEqual({ status: 'unknown', err: null })
  const result = await request(`${path}?cluster=mainnet`, env)
  expect(result.response.status).toBe(502)
  expect(result.response.headers.get('cache-control')).toBe('no-store')
  expect(fetch.mock.calls[0]?.[0]).toBe('https://rpc.example.com')
})

it('falls back to the second devnet RPC when the official RPC rejects the Worker', async () => {
  const fetch = vi.fn()
    .mockResolvedValueOnce(new Response(null, { status: 403 }))
    .mockResolvedValueOnce(Response.json({ result: { value: [{ confirmationStatus: 'finalized', err: null }] } }))
  vi.stubGlobal('fetch', fetch)
  const result = await request(`${path}?cluster=devnet`)
  expect(result.body).toEqual({ status: 'finalized', err: null })
  expect(fetch.mock.calls.map(([url]) => url)).toEqual([
    'https://api.devnet.solana.com', 'https://solana-devnet.api.onfinality.io/public',
  ])
})

it('checks another public provider when both the official and first fallback are unavailable', async () => {
  const fetch = vi.fn()
    .mockResolvedValueOnce(new Response(null, { status: 403 }))
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(Response.json({ result: { value: [{ confirmationStatus: 'finalized', err: null }] } }))
  vi.stubGlobal('fetch', fetch)
  expect((await request(`${path}?cluster=devnet`)).body).toEqual({ status: 'finalized', err: null })
  expect(fetch.mock.calls[2]?.[0]).toBe('https://solana-devnet.gateway.tatum.io')
})
