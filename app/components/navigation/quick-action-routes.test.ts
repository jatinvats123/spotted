import { expect, it } from 'vitest'
import { quickActionItems, quickActionRoute } from './quick-action-routes'

it('routes both shortcuts by stable action ID', () => {
  expect(quickActionItems.map(({ id }) => quickActionRoute(id))).toEqual(['/spot', '/portfolio'])
  expect(quickActionRoute('unknown')).toBeNull()
})
