// Live coverage check: which well-known companies have a buyable tokenized stock on Solana.
// Needs a running local Worker: `npx wrangler dev --port 8787` in backend/.
// Usage: node scripts/coverage.mjs [baseUrl]
import { writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const BASE = process.argv[2] ?? 'http://127.0.0.1:8787'
const TICKERS = (
  'AAPL TSLA NVDA AMZN MSFT GOOGL META NFLX SBUX MCD KO PEP NKE DIS WMT COST V MA COIN MSTR ' +
  'AMD INTC UBER ABNB SPOT PG JNJ CMG HD HOOD PLTR SHOP BKNG CRCL'
).split(' ')
const MIN_LIQUIDITY_USD = 25_000

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const usd = (value) =>
  value === null || value === undefined
    ? '—'
    : '$' + value.toLocaleString('en-US', { maximumFractionDigits: value >= 1 ? 2 : 6, minimumFractionDigits: value >= 1 ? 2 : 0 })
const compactUsd = (value) =>
  value === null || value === undefined
    ? '—'
    : '$' + new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 }).format(value)

const isBuyable = (v) => Boolean(v.solanaMint) && typeof v.priceUsd === 'number' && v.priceUsd > 0 &&
  typeof v.liquidityUsd === 'number' && v.liquidityUsd >= MIN_LIQUIDITY_USD

const results = []
for (const [index, ticker] of TICKERS.entries()) {
  if (index > 0) await sleep(1000)
  let entry
  try {
    const response = await fetch(BASE + '/v1/stock/' + encodeURIComponent(ticker))
    const body = await response.json()
    if (!response.ok) {
      entry = { ticker, status: response.status, error: body?.error?.code ?? 'http_' + response.status }
    } else {
      const versions = Array.isArray(body.versions) ? body.versions : []
      const buyable = versions.filter(isBuyable).sort((a, b) => b.liquidityUsd - a.liquidityUsd)
      const best = buyable[0] ?? null
      entry = {
        ticker,
        status: response.status,
        company: body.company ?? null,
        rwaId: versions[0]?.rwaId ?? null,
        solanaVersions: versions.filter((v) => v.solanaMint).length,
        best,
        buyable: best !== null,
        response: body,
      }
    }
  } catch (error) {
    entry = { ticker, status: 0, error: String(error?.message ?? error) }
  }
  results.push(entry)
  process.stderr.write(ticker + ' ' + (entry.error ? 'error ' + entry.error : entry.buyable ? 'buyable' : 'not buyable') + '\n')
}

const generatedAt = new Date().toISOString()
const lines = [
  'Generated ' + generatedAt + ' from live CoinGecko data via the Spotted Worker.',
  '',
  'Buyable = a Solana mint, a price above $0 and at least $25,000 of pool liquidity. Best = the buyable version with the most liquidity.',
  '',
  '| Ticker | Company | RWA id | Best Solana token | Issuer | Price | Liquidity | Buyable |',
  '| --- | --- | --- | --- | --- | ---: | ---: | --- |',
]
for (const r of results) {
  if (r.error) {
    lines.push(`| ${r.ticker} | — | — | — | — | — | — | No (${r.error}) |`)
    continue
  }
  const b = r.best
  lines.push(
    `| ${r.ticker} | ${r.company ?? '—'} | ${r.rwaId ? '`' + r.rwaId + '`' : '—'} | ${b ? b.symbol : '—'} | ${b?.issuer ?? '—'} | ${b ? usd(b.priceUsd) : '—'} | ${b ? compactUsd(b.liquidityUsd) : '—'} | ${r.buyable ? 'Yes' : 'No'} |`,
  )
}
const buyable = results.filter((r) => r.buyable)
lines.push('', `${buyable.length} of ${results.length} tickers are buyable on Solana.`, '')
lines.push('Buyable RWA ids: ' + buyable.map((r) => '`' + r.rwaId + '`').join(', '))

const markdown = lines.join('\n')
console.log(markdown)
await writeFile(
  fileURLToPath(new URL('./coverage.json', import.meta.url)),
  JSON.stringify({ generatedAt, base: BASE, minLiquidityUsd: MIN_LIQUIDITY_USD, results }, null, 2) + '\n',
)
