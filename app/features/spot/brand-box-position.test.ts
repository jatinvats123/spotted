import { expect, it } from 'vitest'
import { brandBoxPosition } from './brand-box-position'

it('maps normalized boxes to the frozen image inside the letterboxed viewport', () => {
  expect(brandBoxPosition({ x: 0.25, y: 0.5, w: 0.25, h: 0.25 }, 360, 640, 720, 360))
    .toEqual({ left: 90, top: 320, width: 90, height: 45 })
  expect(brandBoxPosition({ x: 0, y: 0, w: 1, h: 1 }, 360, 600, 200, 600))
    .toEqual({ left: 80, top: 0, width: 200, height: 600 })
})
