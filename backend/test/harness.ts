import { vi } from 'vitest'
import { app } from '../src/index'

/** Test harness: runs the Worker with an in-memory KV, a no-op cache and a fetch stub keyed by upstream path. */

export const pass = { limit: async () => ({ success: true }) }

export function memoryKv(initial: Record<string, string> = {}) {
  const store = new Map(Object.entries(initial))
  return {
    store,
    async get(key: string, type?: string) {
      const value = store.get(key)
      if (value === undefined) return null
      return type === 'json' ? JSON.parse(value) : value
    },
    async put(key: string, value: string) {
      store.set(key, value)
    },
  } as unknown as KVNamespace & { store: Map<string, string> }
}

export function makeContext() {
  const pending: Promise<unknown>[] = []
  const ctx = {
    waitUntil(promise: Promise<unknown>) { pending.push(promise) },
    passThroughOnException() {},
    props: {},
  } as unknown as ExecutionContext
  return { ctx, settle: () => Promise.allSettled(pending) }
}

export type Upstream = Record<string, unknown | ((url: URL) => Response | unknown)>

/**
 * Stubs global fetch. Keys are CoinGecko paths after /api/v3 (with query) or full Jupiter URLs without query.
 * Unknown requests return 404 so missing fixtures surface as not_found.
 */
export function stubUpstream(routes: Upstream) {
  const calls: string[] = []
  vi.stubGlobal('caches', { default: { match: async () => undefined, put: async () => undefined } })
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url)
    const cgPath = url.href.startsWith('https://pro-api.coingecko.com/api/v3')
      ? url.href.slice('https://pro-api.coingecko.com/api/v3'.length)
      : null
    const key = cgPath ?? url.origin + url.pathname
    calls.push(key)
    const route = routes[key]
    if (route === undefined) return Response.json({ error: 'not found' }, { status: 404 })
    const value = typeof route === 'function' ? (route as (url: URL) => unknown)(url) : route
    return value instanceof Response ? value : Response.json(value)
  }))
  return calls
}

export function makeEnv(kv = memoryKv()) {
  return {
    COINGECKO_API_KEY: 'test-key',
    JUPITER_API_KEY: undefined,
    REQUEST_LIMIT: pass,
    VISION_LIMIT: pass,
    SWAP_LIMIT: pass,
    SPOTTED_KV: kv,
  }
}

export async function request(path: string, env = makeEnv(), context = makeContext()) {
  const response = await app.fetch(new Request('http://worker.local' + path), env, context.ctx)
  return { response, body: await response.json() as Record<string, unknown>, context }
}
