/** Cache-Control for every Worker response; Workers Caching would otherwise keep a GET 200 for 2 hours. */
export function cacheControlFor(path: string, status: number, query?: URLSearchParams) {
  if (status < 200 || status > 299) return 'no-store'
  if (path === '/v1/search' || /^\/v1\/rwa\/[^/]+\/chart$/.test(path)) return 'public, max-age=600, stale-while-revalidate=3600'
  if (/^\/v1\/onchain\/token\/[^/]+\/ohlcv$/.test(path)) {
    return (query?.get('range') ?? '1W').toUpperCase() === '1D' ? 'public, max-age=60' : 'public, max-age=600'
  }
  if (/^\/v1\/onchain\/token\/[^/]+\/activity$/.test(path)) return 'public, max-age=30'
  if (/^\/v1\/onchain\/token\/[^/]+\/holders$/.test(path)) return 'public, max-age=600'
  if (/^\/v1\/wallet\/[^/]+\/portfolio$/.test(path)) return 'public, max-age=60'
  if (path === '/v1/fx' || path === '/v1/fx/') return 'public, max-age=600'
  if (path === '/v1/issuer' || path === '/v1/issuer/') return 'public, max-age=3600'
  if (path === '/v1/discover' || path === '/v1/discover/') return 'public, max-age=60'
  if (/^\/v1\/(stock|onchain|collection)\//.test(path)) return 'public, max-age=60, stale-while-revalidate=300'
  return 'no-store'
}
