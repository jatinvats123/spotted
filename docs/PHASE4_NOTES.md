# Phase 4 notes: Collection, Seeker perks, price alerts, widget

Branch `phase-4`, built on `phase-3`. Owner: Claude.

## What it adds

| Feature | Where | Data |
|---|---|---|
| **Collection** ("My spots"): every scan, paper spot and buy, with the price when spotted vs now | `app/features/collection/`, `app/app/(tabs)/collection.tsx` | CoinGecko onchain token prices via `GET /v1/collection/prices` |
| **Seeker perks**: Seeker Genesis Token (SGT) verification → "Seeker Genesis" badge, Genesis-spotter label on Collection, SKR preselected as the pay token | `app/features/seeker/` | Solana mainnet RPC via `@solana-mobile/skr-genesis-token` (Token-2022 group membership, not names) |
| **Price alerts**: per spot, "tell me at ±5% / ±10% from my spot price" | `app/features/alerts/` | Local notifications + WorkManager background check, no push server |
| **Home-screen widget**: newest 3 spots with price and move since spotted | `app/features/widget/` | Same prices as Collection |

## Backend

`GET /v1/collection/prices?mints=a,b,c` (1–30 unique Solana mints)

```json
{ "prices": { "<mint>": { "priceUsd": 349.94, "change24h": -3.21 } }, "source": "geckoterminal" }
```

- One CoinGecko call: `/onchain/simple/networks/solana/token_price/{mints}?include_24hr_price_change=true`. Mints are sorted so the same set always hits the same cache entry (60 s).
- Unknown mints return `{ priceUsd: null, change24h: null }`.
- Errors: `400 invalid_mints`.
- Files: `backend/src/collection.ts`, `backend/test/collection.test.ts`, `backend/test/fixtures/collection-prices.json`. Mounted in `index.ts` next to `/v1/swap`.

## App

### Collection store
- `SpotRecord` (`features/collection/types.ts`), saved in AsyncStorage `spotted:collection:v1`, newest first, max 200.
- `useCollection()` returns `{ items, ready, add, remove, setAlert, reload }`; `<CollectionProvider>` sits in `AppProviders`.
- The baseline price for "since you spotted":
  - **paper**: the token's GeckoTerminal price at the time
  - **buy**: what you actually paid (USD spent ÷ tokens received)
  - **scan**: the price the Spot screen showed

### Trade screen
`app/trade.tsx` now:
- adds a `paper` or `buy` record after each success;
- shows "See it in your Collection" on the receipt;
- preselects SKR as the pay token for Seeker Genesis holders, until the user picks another.

### Price alerts
- **Turning one on:** the alert chips on each Collection card call `enableAlerts()`. On Android 13+ that asks for notification permission, creates the `price-alerts` channel, and registers the `spotted-price-alerts` background task (≥15 min, inexact, WorkManager).
- **The check:** `checkPricesNow()` prices the whole collection once, refreshes the widget, and runs `runAlertCheck`. That fires one local notification per threshold crossing, per direction, and saves `firedDirection` so the same move isn't announced twice. A move back the other way can fire again.
- **When it runs:** from the background task, and whenever the app comes to the foreground.
- **Tapping an alert** opens `/stock/{rwaId}` when known, otherwise the Collection.
- Logic with no native imports, so it's unit-tested: `features/alerts/alert-check.ts`, `features/collection/collection-math.ts`.

### Seeker perks
- `useSeekerStatus(owner)` always reads **mainnet** (SGT and SKR live there, whatever cluster the app uses). It returns `{ isGenesisHolder, skrBalance }`.
- No feature is locked behind SGT. Perks are cosmetic or convenience.

## Merge wiring (Step 6)
- **GPT's Spot screen:** when a stock match is shown, call:
  ```ts
  useCollection().add({ kind: 'scan', symbol, name, mint, rwaId, company, ticker, issuer, priceUsd })
  ```
  The mint is the recommended Solana version, so prices line up. That's one line in `app/app/(tabs)/spot.tsx` or the result component.
- **`app.json` and `package.json`** conflict with GPT's camera/image-picker plugins and dependencies. Keep both sets.
- **`backend/src/index.ts`** mounts: vision (GPT), swap and collection (Claude).

## README-ready: "Seeker features"

> Spotted is built for Seeker. It verifies your **Seeker Genesis Token** on-chain (Token-2022 group membership, via `@solana-mobile/skr-genesis-token`) and gives Genesis holders a badge and **SKR-first checkout**: SKR is preselected when you buy a tokenized stock. Wallet actions go through **Mobile Wallet Adapter** (Seed Vault on Seeker). Everything you spot lands in your **Collection** with the price when you spotted it, and **local price alerts** tell you when something you spotted moved 5% or 10%. No account or push server needed.

## README-ready: "How the CoinGecko API is used" (collection part)

> The Collection prices every spotted token in **one batched call** to CoinGecko's onchain `simple/token_price` endpoint (with 24 h change), cached for 60 seconds at the edge. The same call powers the background price alerts and the home-screen widget.

## Native modules added
- `expo-notifications`, `expo-background-task`, `expo-task-manager` (alerts)
- `@solana-mobile/skr-genesis-token` (pure JS)
- `expo-widgets` + `@expo/ui` (widget; Android support is opt-in via `enableAndroid`)
