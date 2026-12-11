import { afterEach, describe, expect, it, vi } from 'vitest'
import { findIssuerId, issuerSchema, issuersListSchema, normalizeIssuer } from '../src/issuer'
import detail from './fixtures/issuer-xstocks.json'
import list from './fixtures/issuers-list.json'
import { makeEnv, request, stubUpstream } from './harness'

afterEach(() => vi.unstubAllGlobals())

describe('issuer lookup', () => {
  const issuers = issuersListSchema.parse(list)

  it('matches a token issuer name to a CoinGecko issuer id', () => {
    expect(findIssuerId(issuers, 'xStocks')).toBe('xstocks-ecosystem')
    expect(findIssuerId(issuers, 'Backpack Securities')).toBe('backpack-securities-ecosystem')
    expect(findIssuerId(issuers, 'Nobody Inc')).toBeNull()
    expect(findIssuerId(issuers, '')).toBeNull()
  })

  it('normalizes name, logo and token count', () => {
    const result = normalizeIssuer(issuerSchema.parse(detail))
    expect(result).toEqual({ id: 'xstocks-ecosystem', name: 'xStocks', image: detail.image.large, tokenCount: detail.tokens.length })
  })
})

describe('GET /v1/issuer', () => {
  it('serves the issuer profile with a 1 hour cache', async () => {
    stubUpstream({ '/rwas/issuers/list': list, '/rwas/issuers/xstocks-ecosystem': detail })
    const { response, body } = await request('/v1/issuer?name=xStocks', makeEnv())
    expect(response.status).toBe(200)
    expect(response.headers.get('Cache-Control')).toBe('public, max-age=3600')
    expect(body.name).toBe('xStocks')
    expect(body.tokenCount).toBe(detail.tokens.length)
  })

  it('returns 404 for an unknown issuer and 400 without a name', async () => {
    stubUpstream({ '/rwas/issuers/list': list })
    expect((await request('/v1/issuer?name=Nobody', makeEnv())).response.status).toBe(404)
    expect((await request('/v1/issuer', makeEnv())).response.status).toBe(400)
  })
})
