# Spotted Phase 1 upgrade

Phase 1 merged the camera and Solana trading work, regenerated CoinGecko coverage, added the branded app and redesigned screens, added widget attribution, and set up Android release signing and CI. The Worker serves the landing, privacy, and terms pages, sets route-specific cache headers, and uses Cloudflare rate-limit bindings and KV.

## Worker routes

The route and limit inventory below comes from `backend/src/index.ts`, `backend/src/cache-control.ts`, and `backend/wrangler.jsonc`, inspected on 11 December 2026 UTC. The route tree includes its subsequent Phase 2 additions.

| Method and path | Purpose | Rate limit per IP per minute |
| --- | --- | ---: |
| GET `/`, `/privacy.html`, `/terms.html` | Public pages | Static assets |
| GET `/health` | Worker health | Outside the API limiter |
| GET `/v1/search`, `/v1/stock/:query`, `/v1/rwa/:id/chart` | Search, issuer comparisons, fair prices and historical RWA prices | 120 |
| GET `/v1/onchain/token/:mint` and `/ohlcv`, `/activity`, `/holders` subroutes | GeckoTerminal token details, price history, trades and holders | 120 |
| GET `/v1/collection/prices` | Batched Collection and widget prices | 120 |
| GET `/v1/wallet/:address/portfolio`, `/v1/fx`, `/v1/discover`, `/v1/issuer` | Holdings and PnL, currency conversion, movers and issuer profiles | 120 |
| GET `/v1/swap/quote`, POST `/v1/swap/execute` | Jupiter order quote and execution | 20 swap requests, also subject to the API limit |
| POST `/v1/vision/identify` | Photo identification and asset matching | 10 scans, also subject to the API limit |

Worker errors, photo scans and swap routes use `no-store`. Public market GETs use the route-specific cache headers. KV stores the Discover catalog and tokenized-stock coin index.

## Buyable Solana RWA IDs

The coverage run in [Phase 2 notes](PHASE2_NOTES.md) recorded these IDs at `2026-12-10T20:28:23.943Z`.

`apple`, `tesla`, `nvidia`, `amazon`, `microsoft`, `alphabet-class-a`, `meta-platforms`, `mcdonald-s`, `coca-cola`, `nike`, `costco`, `coinbase`, `microstrategy`, `amd`, `intel`, `johnson-johnson`, `robinhood-markets`, `palantir-technologies`, `shopify`, `circle-internet-group`.

## Vision evaluation

The initial round matched 11 of 12 single-brand photos. The final 15-photo run at `2026-12-11T09:42:22.589Z` matched 10 of 15 overall, with a 3,011 ms median. All ten successful responses matched their labels. Five upstream provider errors kept the final run below the end-to-end threshold. [Per-photo results and all three rounds](VISION_EVAL.md)

## Open issues

- The GitHub repository is public. The authenticated CLI needs the `workflow` scope before it can push the CI definition.
- The existing Phase 1 stock captures are empty and the Collection and Wallet captures are identical black frames. The Spot and Search captures were recovered.
- Gemini provider errors intermittently interrupted photo identification during the expanded runs.

The issuer route was missing from the initial production deployment. The approved Worker deployment restored it, and the xStocks profile returned HTTP 200 at `2026-12-11T09:18:32.880Z`.
