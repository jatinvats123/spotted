// Real-photo evaluation of POST /v1/vision/identify.
// Needs a running local Worker: `npx wrangler dev --port 8787` in backend/.
// Photos are named <brand>-<n>.jpg; the prefix is the expected brand. Name photos with
// several brands `multi-<n>.jpg`: they are reported but not counted in single-brand accuracy.
// Usage: node scripts/vision-eval.mjs [photoDir] [baseUrl]
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const PHOTO_DIR = process.argv[2] ?? 'C:/Users/jatin/seeker/test-photos'
const BASE = process.argv[3] ?? 'http://127.0.0.1:8787'
// VISION_LIMIT allows 10 scans per minute per IP, so space the requests out.
const SPACING_MS = 6500

// Expected brand → what a correct answer looks like.
const EXPECTED = {
  'coca-cola': { company: 'Coca-Cola' }, coke: { company: 'Coca-Cola' }, cocacola: { company: 'Coca-Cola' },
  pepsi: { company: 'PepsiCo' }, nike: { company: 'Nike' },
  apple: { company: 'Apple' }, iphone: { company: 'Apple' }, macbook: { company: 'Apple' },
  starbucks: { company: 'Starbucks' }, amazon: { company: 'Amazon' },
  mcdonalds: { company: "McDonald" }, 'mcdonald-s': { company: "McDonald" }, netflix: { company: 'Netflix' },
  tesla: { company: 'Tesla' }, microsoft: { company: 'Microsoft' },
  google: { company: 'Alphabet' }, alphabet: { company: 'Alphabet' }, youtube: { company: 'Alphabet' },
  visa: { company: 'Visa' }, mastercard: { company: 'Mastercard' }, samsung: { company: 'Samsung' },
  gold: { commodity: 'gold' }, silver: { commodity: 'silver' },
  sol: { coin: 'SOL' }, solana: { coin: 'SOL' }, bonk: { coin: 'BONK' }, bitcoin: { coin: 'BTC' }, btc: { coin: 'BTC' },
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const norm = (value) => String(value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')

function expectedFor(brand) {
  return EXPECTED[brand] ?? { company: brand.replace(/(^|-)([a-z])/g, (_, dash, c) => (dash ? ' ' : '') + c.toUpperCase()) }
}

function judge(brand, body) {
  if (brand === 'multi') return null
  const expected = expectedFor(brand)
  const id = body?.identification
  const match = body?.match
  if (expected.commodity) return id?.kind === 'commodity' && id?.commodity === expected.commodity
  if (expected.coin) return match?.type === 'coin' && norm(match.symbol) === norm(expected.coin)
  return match?.type === 'stock' && norm(match.company).includes(norm(expected.company))
}

async function identify(file) {
  const jpeg = await sharp(file)
    .rotate()
    .resize({ width: 768, height: 768, fit: 'inside' })
    .jpeg({ quality: 70 })
    .toBuffer()
  for (let attempt = 0; attempt < 3; attempt++) {
    const started = performance.now()
    const response = await fetch(BASE + '/v1/vision/identify', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ image: jpeg.toString('base64'), mediaType: 'image/jpeg' }),
    })
    const ms = Math.round(performance.now() - started)
    const body = await response.json().catch(() => null)
    if (response.status === 429) {
      await sleep(61_000)
      continue
    }
    return { status: response.status, ms, body }
  }
  return { status: 429, ms: null, body: null }
}

const photoPattern = /^([a-z0-9]+(?:-[a-z0-9]+)*)-\d+\.jpg$/i
const files = (await readdir(PHOTO_DIR, { withFileTypes: true }))
  .filter((entry) => entry.isFile() && photoPattern.test(entry.name))
  .map((entry) => entry.name)
  .sort()
if (files.length < 12) {
  console.error(`Expected at least 12 photos named <brand>-<n>.jpg in ${PHOTO_DIR}, found ${files.length}.`)
  process.exit(1)
}

const rows = []
for (const [index, name] of files.entries()) {
  if (index > 0) await sleep(SPACING_MS)
  const brand = name.match(photoPattern)[1].toLowerCase()
  const result = await identify(join(PHOTO_DIR, name))
  const correct = result.status === 200 ? judge(brand, result.body) : false
  rows.push({ name, brand, ...result, correct })
  process.stderr.write(`${name} ${result.status} ${result.ms}ms ${correct === null ? 'multi' : correct ? 'correct' : 'wrong'}\n`)
}

const wranglerConfig = await readFile(fileURLToPath(new URL('../wrangler.jsonc', import.meta.url)), 'utf8')
const model = wranglerConfig.match(/"VISION_MODEL"\s*:\s*"([^"]+)"/)?.[1] ?? 'unknown'
const runAt = new Date().toISOString()
const single = rows.filter((r) => r.correct !== null)
const right = single.filter((r) => r.correct).length
const accuracy = single.length ? Math.round((right / single.length) * 1000) / 10 : 0
const answered = single.filter((r) => r.status === 200).length
const answeredAccuracy = answered ? Math.round((right / answered) * 1000) / 10 : null
const latencies = rows.map((r) => r.ms).filter((ms) => typeof ms === 'number').sort((a, b) => a - b)
const median = latencies.length
  ? latencies.length % 2
    ? latencies[(latencies.length - 1) / 2]
    : Math.round((latencies[latencies.length / 2 - 1] + latencies[latencies.length / 2]) / 2)
  : null

const cell = (value) => (value === null || value === undefined || value === '' ? '—' : String(value).replace(/\|/g, '/'))
const lines = [
  '# Vision evaluation',
  '',
  `Run ${runAt} · model ${model} · ${rows.length} photos`,
  '',
  'Each photo was resized to a 768 px long edge, encoded at JPEG quality 70 and sent to a local Worker (`POST /v1/vision/identify`). Correct = the matched company contains the expected company, a coin match with the expected symbol for crypto, or `kind: commodity` for gold. Photos named `multi-*` hold several brands and are not counted.',
  '',
  '| Photo | Expected | kind | company | ticker | match id | Correct? | ms |',
  '| --- | --- | --- | --- | --- | --- | --- | ---: |',
]
for (const r of rows) {
  const id = r.body?.identification
  const match = r.body?.match
  const expected = r.brand === 'multi' ? 'several brands' : (() => {
    const e = expectedFor(r.brand)
    return e.company ?? (e.coin ? 'coin ' + e.coin : 'commodity ' + e.commodity)
  })()
  const kind = r.status === 200 ? id?.kind : ['HTTP ' + r.status, r.body?.error?.code].filter(Boolean).join(' · ')
  lines.push(
    `| ${r.name} | ${cell(expected)} | ${cell(kind)} | ${cell(id?.company)} | ${cell(id?.ticker ?? id?.cryptoSymbol)} | ${cell(match?.id)} | ${r.correct === null ? 'n/a' : r.correct ? 'Yes' : 'No'} | ${cell(r.ms)} |`,
  )
}
lines.push(
  '',
  `**Single-brand accuracy:** ${right}/${single.length} = ${accuracy}%`,
  '',
  `**Accuracy among HTTP 200 responses:** ${answeredAccuracy === null ? '—' : `${right}/${answered} = ${answeredAccuracy}%`}`,
  '',
  `**Median latency:** ${median === null ? '—' : median + ' ms'} (all ${latencies.length} requests, measured from this PC to the local Worker, including Gemini and CoinGecko calls)`,
  '',
)
const markdown = lines.join('\n')
console.log(markdown)
await writeFile(fileURLToPath(new URL('../../docs/VISION_EVAL.md', import.meta.url)), markdown)
