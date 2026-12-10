# CoinGecko data verification

Live Pro API checks run on December 10, 2026. The captures are observations at that time.

## Company to Solana pools

1. `GET /search?query=Tesla` returns the underlying company in `rwas`. Select `asset_type: "stock"`; the same search also returns an inverse Tesla ETF. This response has no issuer field.
2. `GET /rwas/list?asset_type=stock` confirms the underlying ID `tesla`. `GET /rwas/tesla?tokens=true&tokenized_market_data=true` gives all 13 CoinGecko-listed versions. Without `tokens=true`, the live detail response omits the entire token array. Use `tokens[].platforms.solana` for the mint and `tokens[].issuer_details.name` for the issuer.
3. Batch Solana mints in `GET /onchain/simple/networks/solana/token_price/{mints}?include_24hr_price_change=true`. Use the mint keys in `data.attributes.token_prices` and `data.attributes.h24_price_change_percentage`. The individual requests also returned a null price and an empty change string for some mints.
4. Per mint, `GET /onchain/networks/solana/tokens/{mint}/pools` supplies `reserve_in_usd` and `volume_usd.h24`. Spotted chooses the highest-reserve pool among the returned rows and shows the 24-hour volume for that same pool. This is a pool snapshot.
5. `GET /onchain/networks/solana/tokens/{mint}` supplies token metadata and aggregate metrics. `GET /onchain/networks/solana/tokens/{mint}/info` supplies `gt_score`, `holders.count`, and mint/freeze authority status when reported. Missing values stay null.
6. `GET /coins/markets?vs_currency=usd&ids={token_ids}` batches CoinGecko market quotes for versions with no Solana price or mint. These quotes can reflect trading on multiple chains and venues. Spotted labels the source per price.

| Tesla version | Solana mint | GeckoTerminal price | Returned pools |
| --- | --- | --- | --- |
| Tesla xStock | `XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB` | Available | Available |
| Tesla (Ondo Tokenized Stock) | `KeGv7bsfR4MheC1CkmnAVceoApjrkvBhHYjWb67ondo` | Null | Available, with zero 24-hour volume in the two sampled pools |
| Tesla (Backpack Securities) | `TSLAqBbv4CNCnzWFeB7LmydAyEiNMJtve7DYKLpdK4S` | Available | Available |
| Tesla (Securitize Tokenized Stock) | `HMgreFGFGZswE8L2zF2hNeWaSunwFAV93gWiTB9tjFUv` | Null | Empty |

## Reference price and chart

`/rwas/markets?symbols=tsla` returned `tokenized_market_data.current_price` of 349.8 USD. Adding `include_non_tokenized=true` did not expose a separate TSLA share quote. The aggregate reflects the tokenized market. Phase 2 can compare issuer prices against this aggregate when it is present and should label the comparison accordingly.

`/rwas/tesla/tickers` returned venue pairs, CoinGecko coin IDs, prices, and volumes. Those are venue quotes. `/rwas/tesla/market_chart?days=7` returned `tokenized_prices` as pairs of Unix milliseconds and USD prices.

## Other discovery paths

- `/onchain/pools/megafilter?networks=solana&quote_token_preset=rwa_stock` returned a pool feed that included stock-token pairs. It is useful for discovery across companies. The underlying RWA ID provides the issuer list for a specific company.
- `/coins/categories/list` returned `xstocks-ecosystem` and `tokenized-stock`. The xStocks category plus `/coins/tesla-xstock` returned the same Solana mint. Wrapped TSLAx had no Solana mint in its CoinGecko detail.

## Trimmed live examples

```json
{"id":"tesla","name":"Tesla","symbol":"TSLA","asset_type":"stock"}
```

```json
{"id":"tesla-xstock","symbol":"tslax","issuer_details":{"name":"xStocks"},"platforms":{"solana":"XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB"}}
```

```json
{"name":"TSLAx / USDC","reserve_in_usd":"1902368.2181","volume_usd":{"h24":"1871666.96534079"}}
```

```json
{"tokenized_prices":[[1796288400000,420.74852096501024],[1796292000000,418.32421153328204]]}
```

## Request budget

A cold Tesla search and detail lookup from its RWA ID use 13 upstream requests with four Solana mints. That covers one search, one RWA detail, one RWA market request, one batch CoinGecko market request, one batch Solana price request, and two per-mint requests for info and pools. Allow about 13 credits at one credit per request. The standalone mint route uses four requests and the chart uses one. Search and metadata cache for one hour, prices and pools for one minute, and chart data for ten minutes.

[CoinGecko API endpoint overview](https://docs.coingecko.com/reference/endpoint-overview)
