import { expect, it } from 'vitest'
import { notificationHref } from './notification-route'

const mint = 'XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB'
const defaultAction = 'expo.modules.notifications.actions.DEFAULT'

it('routes each action and opens the associated stock or token for default taps', () => {
  const data = { mint, symbol: 'TSLAx', rwaId: 'tesla' }
  expect(notificationHref('buy', data)).toMatchObject({ pathname: '/trade', params: { mint, symbol: 'TSLAx', usd: '5' } })
  expect(notificationHref('open', data)).toEqual({ pathname: '/stock/[id]', params: { id: 'tesla' } })
  expect(notificationHref(defaultAction, { mint })).toEqual({ pathname: '/token/[mint]', params: { mint } })
  expect(notificationHref('open-portfolio', {})).toBe('/portfolio')
  expect(notificationHref(defaultAction, { digest: true })).toBe('/portfolio')
  expect(notificationHref('buy', { ...data, mint: '/profile' })).toBeNull()
  expect(notificationHref(defaultAction, { spotId: 'older-notification' })).toBe('/collection')
})
