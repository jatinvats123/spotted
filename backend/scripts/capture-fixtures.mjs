// Captures live CoinGecko responses into test/fixtures for the Phase 2 parsers.
// Reads COINGECKO_API_KEY from backend/.dev.vars. The key is never printed.
// Usage (from backend/): node scripts/capture-fixtures.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const fixtures = join(root, 'test', 'fixtures')
mkdirSync(fixtures, { recursive: true })

function readKey() {
  const text = readFileSync(join(root, '.dev.vars'), 'utf8')
  for (const line of text.split(/\r?\n/)) {
    const match = /^\s*COINGECKO_API_KEY\s*=\s*"?([^"\s]+)"?\s*$/.exec(line)
    if (match) return match[1]
  }
  throw new Error('COINGECKO_API_KEY is missing from .dev.vars')
}

const key = readKey()
const BASE = 'https://pro-api.coingecko.com/api/v3'
const MINT = 'XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB'
const WALLET = 'S7vYFFWH6BjJyEsdrPQpqpYTqLTrPRK6KW3VwsJuRaS'
const TOKEN = '/onchain/networks/solana/tokens/' + MINT
const FX = 'usd,eur,gbp,inr,ngn,brl,idr,php,vnd,try,jpy,krw,aud,cad,sgd,aed,mxn,zar,pkr,thb'

const endpoints = [
  ['derivatives-tesla', '/derivatives?rwa_ids=tesla'],
  ['rwa-markets-tesla', '/rwas/markets?ids=tesla'],
  ['token-ohlcv-15m', TOKEN + '/ohlcv/minute?aggregate=15&limit=96&currency=usd'],
  ['token-ohlcv-1h', TOKEN + '/ohlcv/hour?aggregate=1&limit=168&currency=usd'],
  ['token-ohlcv-4h', TOKEN + '/ohlcv/hour?aggregate=4&limit=180&currency=usd'],
  ['token-ohlcv-1d', TOKEN + '/ohlcv/day?aggregate=1&limit=90&currency=usd'],
  ['token-trades', TOKEN + '/trades'],
  ['token-info-full', TOKEN + '/info'],
  ['token-holders-chart', TOKEN + '/holders_chart?days=30'],
  ['token-top-holders', TOKEN + '/top_holders'],
  ['wallet-balances', '/onchain/wallets/' + WALLET + '/balances?networks=solana'],
  ['wallet-pnl', '/onchain/wallets/' + WALLET + '/pnl?networks=solana'],
  ['stock-coins-page1', '/coins/markets?vs_currency=usd&category=tokenized-stock&per_page=250&page=1'],
  ['simple-token-price-full', '/onchain/simple/networks/solana/token_price/' + MINT
    + '?include_24hr_price_change=true&include_total_reserve_in_usd=true&include_24hr_vol=true&include_market_cap=true'],
  ['fx-usdc', '/simple/price?ids=usd-coin&vs_currencies=' + FX],
  ['global', '/global'],
  ['issuers-list', '/rwas/issuers/list'],
]

async function fetchJson(path) {
  const response = await fetch(BASE + path, { headers: { 'x-cg-pro-api-key': key, Accept: 'application/json' } })
  const body = await response.json().catch(() => null)
  return { status: response.status, body }
}

/** Keeps the first 30 items of every array when the response is larger than 200 KB. */
function trim(value) {
  if (Array.isArray(value)) return value.slice(0, 30).map(trim)
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, trim(v)]))
  return value
}

function save(name, body) {
  let text = JSON.stringify(body, null, 2)
  if (text.length > 200_000) text = JSON.stringify(trim(body), null, 2)
  writeFileSync(join(fixtures, name + '.json'), text + '\n')
  return text.length
}

function shape(body) {
  if (Array.isArray(body)) {
    const first = body[0]
    return `array(${body.length}) first keys: ${first && typeof first === 'object' ? Object.keys(first).join(', ') : typeof first}`
  }
  if (body && typeof body === 'object') return 'keys: ' + Object.keys(body).join(', ')
  return typeof body
}

let issuersBody = null
for (const [name, path] of endpoints) {
  const { status, body } = await fetchJson(path)
  const size = save(name, body)
  if (name === 'issuers-list') issuersBody = body
  console.log(`${name} ${status} ${size}B ${shape(body)}`)
  await new Promise((resolve) => setTimeout(resolve, 250))
}

const issuers = Array.isArray(issuersBody) ? issuersBody : issuersBody?.data ?? []
const xstocks = issuers.find((item) => /xstocks/i.test(String(item?.id ?? '')) || /xstocks/i.test(String(item?.name ?? '')))
if (xstocks?.id) {
  const { status, body } = await fetchJson('/rwas/issuers/' + encodeURIComponent(xstocks.id))
  const size = save('issuer-xstocks', body)
  console.log(`issuer-xstocks (${xstocks.id}) ${status} ${size}B ${shape(body)}`)
} else {
  console.log('issuer-xstocks: no xStocks issuer found in issuers-list')
}
