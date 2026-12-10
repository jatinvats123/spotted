// Renders every Spotted brand bitmap from the SVG mark. No downloads: fonts come from @expo-google-fonts.
// Usage (from app/): node scripts/render-brand.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Resvg } from '@resvg/resvg-js'

const app = join(dirname(fileURLToPath(import.meta.url)), '..')
const backendPublic = join(app, '..', 'backend', 'public')
const BG = '#0A0B0D'
const TEXT = '#F5F7FA'
const MUTED = '#8A93A0'

const fonts = [
  join(app, 'node_modules/@expo-google-fonts/space-grotesk/700Bold/SpaceGrotesk_700Bold.ttf'),
  join(app, 'node_modules/@expo-google-fonts/inter/500Medium/Inter_500Medium.ttf'),
]

/** The mark's drawing (everything inside the root <svg>), in its 1024 × 1024 coordinate space. */
function markBody(file) {
  const svg = readFileSync(join(app, 'assets/brand', file), 'utf8')
  return svg.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '')
}

/** The mark scaled to `size` px with its top-left corner at (x, y). */
function placeMark(body, x, y, size) {
  return `<g transform="translate(${x} ${y}) scale(${size / 1024})">${body}</g>`
}

function render(svg, width, out) {
  const png = new Resvg(svg, {
    fitTo: { mode: 'width', value: width },
    font: { fontFiles: fonts, loadSystemFonts: false, defaultFontFamily: 'Inter' },
  }).render().asPng()
  mkdirSync(dirname(out), { recursive: true })
  writeFileSync(out, png)
  console.log('wrote', out.replace(app + '\\', '').replace(app + '/', ''), width + 'px')
}

function square(size, { background, body, scale }) {
  const markSize = size * scale
  const offset = (size - markSize) / 2
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">` +
    (background ? `<rect width="${size}" height="${size}" fill="${background}"/>` : '') +
    placeMark(body, offset, offset, markSize) +
    '</svg>'
}

const color = markBody('spotted-mark.svg')
const mono = markBody('spotted-mark-mono.svg')
const images = join(app, 'assets/images')
const store = join(app, 'assets/store')

render(square(1024, { background: BG, body: color, scale: 0.78 }), 1024, join(images, 'icon.png'))
render(square(1024, { body: color, scale: 0.58 }), 1024, join(images, 'android-icon-foreground.png'))
render(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"><rect width="1024" height="1024" fill="${BG}"/></svg>`, 1024, join(images, 'android-icon-background.png'))
render(square(1024, { body: mono, scale: 0.58 }), 1024, join(images, 'android-icon-monochrome.png'))
render(square(512, { body: color, scale: 1 }), 512, join(images, 'splash-icon.png'))
render(square(48, { background: BG, body: color, scale: 0.78 }), 48, join(images, 'favicon.png'))
render(square(512, { background: BG, body: color, scale: 0.78 }), 512, join(store, 'icon-512.png'))

const banner =
  '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="600" viewBox="0 0 1200 600">' +
  `<rect width="1200" height="600" fill="${BG}"/>` +
  placeMark(color, 20, 120, 360) +
  `<text x="440" y="310" font-family="Space Grotesk" font-weight="700" font-size="120" fill="${TEXT}">Spotted</text>` +
  `<text x="444" y="390" font-family="Inter" font-weight="500" font-size="48" fill="${MUTED}">Point. Spot. Own.</text>` +
  '</svg>'
render(banner, 1200, join(store, 'banner-1200x600.png'))

// The Worker's public pages use the store icon and the banner.
writeFileSync(join(backendPublic, 'icon.png'), readFileSync(join(store, 'icon-512.png')))
writeFileSync(join(backendPublic, 'og.png'), readFileSync(join(store, 'banner-1200x600.png')))
console.log('copied icon.png and og.png to backend/public')
