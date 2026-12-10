// Smoke-tests the Phase 2 routes against a Worker and prints status, cf-cache-status and one line each.
// Usage: node scripts/smoke-routes.mjs http://127.0.0.1:8790
const base = process.argv[2] ?? 'http://127.0.0.1:8790'
const MINT = 'XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB'
const WALLET = 'S7vYFFWH6BjJyEsdrPQpqpYTqLTrPRK6KW3VwsJuRaS'
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'

const fmt = (n, d = 2) => (typeof n === 'number' ? n.toFixed(d) : String(n))

function summarize(path, j) {
  if (j.error) return `error ${j.error.code}: ${j.error.message}`
  if (j.fair) {
    const v = j.versions.find((x) => x.solanaMint) ?? j.versions[0]
    return `ref=${fmt(j.fair.reference)} kind=${j.fair.referenceKind} perp=${fmt(j.fair.perpIndex)} tokenized=${fmt(j.fair.tokenizedMarket)} sources=${j.fair.sources.length} ${v?.symbol} $${fmt(v?.priceUsd)} premium=${fmt(v?.premiumPct, 3)}% ${v?.verdict}`
  }
  if (j.candles) return `candles=${j.candles.length} first=${j.candles[0] ? new Date(j.candles[0].t).toISOString() : '-'} last close=${fmt(j.candles.at(-1)?.c)}`
  if (j.trades) return `trades=${j.trades.length} sample=${j.sampleSize} oldest=${j.oldestTs ? new Date(j.oldestTs).toISOString() : '-'} h1=${JSON.stringify(j.h1)}`
  if (j.series) return `holders=${j.count} change30d=${j.change30d} (${fmt(j.changePct30d)}%) top10=${fmt(j.distribution?.top10)}% top1=${fmt(j.top[0]?.percentage)}%`
  if (j.holdings) return `total=$${fmt(j.totalValueUsd, 0)} stocks=$${fmt(j.stocksValueUsd, 0)} pnl=${j.pnlAvailable} unrealized=$${fmt(j.unrealizedPnlUsd, 0)} holdings=${j.holdings.length} stocks=${j.holdings.filter((h) => h.isStock).length}`
  if (j.rates) return `rates=${Object.keys(j.rates).length} INR=${j.rates.INR} EUR=${j.rates.EUR}`
  if (j.catalogPending) return 'catalogPending'
  if (j.gainers) return `items=${j.items.length} built=${j.catalogBuiltAt} gainers=${j.gainers.map((g) => g.ticker).join(',')} losers=${j.losers.map((g) => g.ticker).join(',')} mood=${JSON.stringify(j.mood)}`
  if (j.gtScoreDetails !== undefined) return `price=$${fmt(j.priceUsd)} gt=${fmt(j.gtScore)} details=${JSON.stringify(j.gtScoreDetails)} honeypot=${j.isHoneypot} coin=${j.coingeckoCoinId}`
  if (j.side) return `side=${j.side} usd=${j.usd} out=${j.outAmount} ${j.outputSymbol} impact=${j.priceImpactPct} route=${j.route?.join('+')} error=${j.error?.code ?? null}`
  return JSON.stringify(j).slice(0, 200)
}

const paths = process.argv.slice(3).length ? process.argv.slice(3) : [
  '/v1/stock/tesla',
  '/v1/onchain/token/' + MINT,
  ...['1D', '1W', '1M', '3M'].map((r) => `/v1/onchain/token/${MINT}/ohlcv?range=${r}`),
  `/v1/onchain/token/${MINT}/activity`,
  `/v1/onchain/token/${MINT}/holders`,
  `/v1/wallet/${WALLET}/portfolio`,
  '/v1/fx',
  '/v1/discover',
  `/v1/swap/quote?inputMint=${MINT}&outputMint=${USDC}&amount=1500000`,
]

console.log(new Date().toISOString())
for (const path of paths) {
  const started = Date.now()
  const res = await fetch(base + path)
  const text = await res.text()
  let line
  try { line = summarize(path, JSON.parse(text)) } catch { line = text.slice(0, 160) }
  console.log(`${res.status} [${res.headers.get('cf-cache-status') ?? '-'}] ${Date.now() - started}ms ${path}\n    ${line}`)
}
