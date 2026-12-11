import { expect, it } from 'vitest'
import { app } from '../src/index'

it('serves Digital Asset Links for the release signing certificate', async () => {
  const response = await app.request('/.well-known/assetlinks.json')
  expect(response.status).toBe(200)
  expect(response.headers.get('content-type')).toContain('application/json')
  expect(response.headers.get('cache-control')).toBe('public, max-age=3600')
  expect(await response.json()).toEqual([{
    relation: ['delegate_permission/common.handle_all_urls'],
    target: {
      namespace: 'android_app',
      package_name: 'com.jatinvats.spotted',
      sha256_cert_fingerprints: ['98:B5:08:20:39:9A:16:55:57:B2:B8:D3:63:49:B8:E5:07:80:F3:93:68:2F:FE:7A:2D:55:85:3C:AC:9F:74:8D'],
    },
  }])
})
