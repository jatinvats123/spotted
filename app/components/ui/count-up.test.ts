import { expect, it } from 'vitest'
import { countedPrice } from './count-up'

it('interpolates the initial price and shows live changes immediately', () => {
  expect(countedPrice(120, 120, 0.5)).toBe(60)
  expect(countedPrice(120, 120, 1)).toBe(120)
  expect(countedPrice(115, 120, 0.5)).toBe(115)
  expect(countedPrice(null, 120, 0.5)).toBeNull()
})
