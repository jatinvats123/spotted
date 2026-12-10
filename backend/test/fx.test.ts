import { afterEach, describe, expect, it, vi } from 'vitest'
import { fxSchema, normalizeFx } from '../src/fx'
import fx from './fixtures/fx-usdc.json'
import { makeEnv, request, stubUpstream } from './harness'

afterEach(() => vi.unstubAllGlobals())

describe('GET /v1/fx', () => {
  it('normalizes USDC rates with upper-case codes', () => {
    const result = normalizeFx(fxSchema.parse(fx), 0)
    expect(result.base).toBe('USD')
    expect(result.source).toBe('coingecko-usdc')
    expect(result.rates.INR).toBe(fx['usd-coin'].inr)
    expect(Object.keys(result.rates)).toHaveLength(20)
  })

  it('serves rates with a 10 minute cache', async () => {
    stubUpstream({ '/simple/price?ids=usd-coin&vs_currencies=usd,eur,gbp,inr,ngn,brl,idr,php,vnd,try,jpy,krw,aud,cad,sgd,aed,mxn,zar,pkr,thb': fx })
    const { response, body } = await request('/v1/fx', makeEnv())
    expect(response.status).toBe(200)
    expect(response.headers.get('Cache-Control')).toBe('public, max-age=600')
    expect((body.rates as Record<string, number>).EUR).toBe(fx['usd-coin'].eur)
  })
})
