# Spotted Phase 2 upgrade

## Production Worker

Verified on 11 December 2026 UTC using `backend/scripts/smoke-routes.mjs`, including a post-deploy run started at `09:30:52Z`. Cache statuses are observations from those requests. Swap checks used GET quotes without a taker.

| Route or request | HTTP | `cf-cache-status` | Observed response |
| --- | ---: | --- | --- |
| `/health` | 200 | BYPASS | `{"status":"ok"}` |
| `/v1/search?q=tesla` | 200 | MISS | Tesla stock and Tesla xStock coin matches |
| `/v1/stock/tesla` | 200 | EXPIRED | Fair perp index, tokenized market aggregate and per-version verdicts |
| `/v1/rwa/tesla/chart` | 200 | HIT | Timestamp and USD price pairs |
| `/v1/onchain/token/:mint` | 200 | MISS | TSLAx price, GT Score 79.22 and all five score components |
| `/v1/onchain/token/:mint/ohlcv?range=1D` | 200 | MISS | 96 TSLAx candles |
| `/v1/onchain/token/:mint/ohlcv?range=1W` | 200 | MISS | 168 TSLAx candles |
| `/v1/onchain/token/:mint/ohlcv?range=1M` | 200 | MISS | 180 TSLAx candles |
| `/v1/onchain/token/:mint/ohlcv?range=3M` | 200 | MISS | 90 TSLAx candles |
| `/v1/onchain/token/:mint/activity` | 200 | MISS | 20 recent TSLAx trades from a 300-trade sample |
| `/v1/onchain/token/:mint/holders` | 200 | MISS | 71,559 TSLAx holders and a distribution snapshot |
| `/v1/wallet/:address/portfolio` | 200 | MISS | Public debug wallet with 41 holdings and 20 stocks. No aggregate unrealized stock PnL value in the response. |
| `/v1/fx` | 200 | MISS | 20 rates, including INR 92.38 |
| `/v1/discover` | 200 | EXPIRED | 20 assets with movers, trade volume and liquidity rankings |
| `/v1/issuer?name=xStocks` | 200 | MISS | xStocks profile and token count after the approved deploy, checked at `2026-12-11T09:18:32.880Z` |
| `/v1/collection/prices` | 200 | EXPIRED | GeckoTerminal price and 24-hour change per mint |
| `/v1/swap/quote` · USDC to TSLAx | 200 | BYPASS | 1,471,544 TSLAx base units out for a $5 quote |
| `/v1/swap/quote` · TSLAx to USDC | 200 | BYPASS | 5,122,164 USDC base units out for 1,500,000 TSLAx base units, via Whirlpool |
| POST `/v1/vision/identify` | 2xx | Unrecorded | The signed release recognized the Tesla badge in the gallery test |
| `/` | 200 | MISS | Landing page, checked at `2026-12-11T09:24:01Z` |
| `/privacy.html`, `/terms.html` | 200 | HIT | Public policy pages |

The fair-price examples below are from the run started at `2026-12-11T09:12:09.368Z`. Each row is the Solana version returned by that smoke check. Values are USD.

| Stock | Solana version | Solana price | Perp index | Tokenized market | Verdict |
| --- | --- | ---: | ---: | ---: | --- |
| Tesla | TSLAx | 340.41 | 340.44 | 340.46 | Fair |
| Apple | AAPLx | 341.12 | 340.69 | 340.62 | Fair |
| Nvidia | NVDAx | 124.07 | 123.77 | 123.76 | Fair |

## Source fields and price rules

Mappings are from the live captures in `backend/test/fixtures/` and the Worker parsers.

| Fixture source | Fields used |
| --- | --- |
| RWA derivatives | `rwa_id`, `contract_type`, `index`, `open_interest`, `last_traded_at`, `market`, `symbol` and `funding_rate` |
| RWA markets | `tokenized_market_data.current_price` for the fallback reference |
| Onchain prices | Mint-keyed maps in `data.attributes` for `token_prices`, `h24_price_change_percentage`, `h24_volume_usd`, `market_cap_usd` and `total_reserve_in_usd` |
| OHLCV | `data.attributes.ohlcv_list` contains newest-first tuples. The Worker sorts ascending and converts Unix seconds to milliseconds. |
| Trades | `data[].attributes` supplies `kind`, `volume_in_usd`, `tx_from_address`, `tx_hash`, `is_anomalous`, `pool_dex` and `block_timestamp` when present |
| Token info and holders | `gt_score_details`, `holders.count`, `holders.distribution_percentage`, authority flags, `token_holders_list` and `holders` |
| Wallet balances | `balance_raw` and `decimals` for exact sell sizing. `coingecko_coin_id` joins the tokenized-stock category to obtain the stock flag and image. |
| Wallet PnL | `token_stats` joined by `address`, including average buy price and realized and unrealized PnL. Missing values stay null. |
| FX and global data | USDC rates from `simple/price`, normalized to USD. Discover reads the fear-and-greed object if available. |
| Issuer list and profile | Issuer name resolves to the profile ID. Logo, website and token count appear when present. |

The perp reference is an open-interest-weighted median. It filters by RWA ID, positive index and USD open interest, and trades within two hours. Values more than 3% from the plain median are dropped. With at least two tickers remaining, the reference is the first sorted index to reach half of their combined open interest. The tokenized-market aggregate is the fallback. Each version carries its signed percent gap and verdict. App ranking uses liquidity, proximity to the selected reference and GT Score with weights 50%, 30% and 20%.

NYSE status uses New York local time and daylight saving rules, opens at 09:30, closes at 16:00 on regular trading days, and accounts for weekends and the tracked 2026–27 full holidays and 13:00 early closes. The 1D and 1W charts shade closed intervals. Tokenized assets continue to trade when the exchange is closed.

## Cold-load request budget

Counts below come from the Worker call sites before shared caches are applied. The live sample contained four distinct Tesla Solana mints and 20 Discover assets at `2026-12-11T09:24:01Z`. React Query and Worker caches can reduce the live cost. Global FX and connected wallet requests are listed separately.

| Surface | CoinGecko call sites on cache miss |
| --- | --- |
| Stock, canonical Tesla ID | 13 for the stock payload with four Solana mints: RWA detail, market aggregate, batched market metadata and Solana price, derivatives, then info and pools per mint. Default chart adds 1, activity adds 1, holders add 3, extended token details add 4, and issuer metadata adds up to 2. Maximum 24 before overlap between routes. An empty candle range can add 1 fallback chart request. |
| Discover with a populated KV catalog | 2 for the observed 20-item catalog: one batch for prices and liquidity, and one market-mood request. Empty KV starts a background catalog build and serves a pending response. Catalog rebuilds are separate from screen requests. |
| Connected Portfolio with a populated stock index | 2 for the balances and PnL endpoints. Empty or stale stock-index KV adds up to 8 category pages. Spotted adds 1 batch if it has saved mints. |
| Shared currency provider | 1 FX request on an app-wide cache miss. |

## App and QA

Phase 2 adds the centre-shutter tab bar and onboarding, currency provider, Spot results, Stock v2 cards, Discover, Owned portfolio and Trade v2. Trade uses the shared amount display and hold control, sizes sales in integer base units and shows a receipt with the chain Explorer link. Profile holds account actions, network and currency settings, price-alert permission, data links and devnet tools.

[Android QA and attribution audit](QA.md) records the release checks and screenshot evidence. `expo-localization` resolved to `58.0.5`.

The final audit added attribution to stock, token and Spotted price surfaces. The shared currency formatter now also covers pool liquidity, open interest and saved spot prices. Worker transport errors use a user-facing connection message and preserve cancellation and HTTP errors.

## Definition of Done

| Result | Item | Verification |
| --- | --- | --- |
| ✅ | Live CoinGecko fixtures and field mappings | Captured route fixtures and passing Worker parser tests. |
| ✅ | Perp reference, version verdicts and ranking | Production Tesla, Apple and Nvidia responses and ranking tests. |
| ✅ | Production Phase 2 routes | Production smoke requests, fixture tests and the Discover KV refresh configuration. |
| ✅ | Centre shutter, three tabs, Profile and onboarding | Release emulator flows and screenshots. |
| ✅ | Staged Spot, live result and Collection dedupe | Tesla gallery result with stock navigation, one visible Spotted entry and passing dedupe tests. The corpus reliability gap is recorded below. |
| ✅ | Stock v2 and closed-market chart | Four ranges, a selected point, the three fair-price values, sources, versions, Activity, Holders, token controls, issuer and sticky trade controls. |
| ✅ | Discover live movers and rankings | Production catalog and the release's closed-market Discover screen. |
| ❌ | Portfolio holdings and live PnL | Real balances and thin-exit warnings verified. The sample wallet supplied no stock PnL. |
| ❌ | Buy and sell plus confirmed devnet paper receipt | Quotes and wallet guards were verified. Two paper memos finalized on devnet, but Spotted's confirmation request failed to resolve the RPC host, so the receipts and Spotted entries were absent. |
| ✅ | Local currency and USD trade amount | INR display on market screens and the INR hint beside a USD buy amount. |
| ✅ | Market attribution and wording | Screen-by-screen audit and app source search. |
| ❌ | Full release matrix and screenshots | Both themes, the Profile memo and Explorer passed. The in-app paper receipt and live Portfolio PnL remain open. |

## Open verification

- The funded Fake Wallet finalized separate Tesla and Apple paper memos and the Profile test memo on devnet. Profile opened the matching Explorer page. Android reported a DNS error for `api.devnet.solana.com` during both paper-spot confirmations in Spotted, and the app did not show a receipt or save either paper spot to Portfolio. [Funded devnet QA](QA.md#funded-devnet-retest)
- The public debug wallet demonstrated live stock positions and thin-exit warnings. CoinGecko supplied no per-stock PnL for it. The smallest position also exceeded the sell cap at 25%, so the app never showed a priced sale from that holding. The standalone unsigned sell quote succeeded.
- The final vision corpus scored 10/15 end to end and 10/10 on HTTP 200 responses, with a 3,011 ms median across all requests. Five provider errors kept the run below the threshold. The live gallery retry succeeded on the Tesla badge. [Vision evaluation](VISION_EVAL.md)
- GitHub is public and the landing page already targets the correct Releases URL. The next push requires the GitHub CLI `workflow` scope and explicit approval. Remote CI verification follows that push.
