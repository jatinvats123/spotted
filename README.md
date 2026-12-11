# Spotted

Point your camera at anything you buy. Own the company behind it on Solana.

Spotted is an Android app for the Long Tail Seeker Mobile Apps hackathon. The hackathon build window started on December 1, 2026.

<p>
  <img src="docs/screenshots/phase1/01-spot-dark.png" alt="Spot screen" width="260">
  <img src="docs/screenshots/phase1/03-stock-dark.png" alt="Stock screen with the best way to own on Solana" width="260">
</p>

## What works today

- **Camera and photo identification.** Scan a product or pick a photo. The Worker sends the image to Gemini, which names the brand and its public parent company, then checks the match against CoinGecko. See [spot.tsx](app/app/(tabs)/spot.tsx), [features/spot](app/features/spot) and [vision.ts](backend/src/vision.ts).
- **Stock comparison.** Every tokenized version of a company, with the CoinGecko tokenized market price, a 7-day chart and the "Best way to own on Solana", ranked by pool liquidity, distance from the market price and GT Score. See [stock/[id].tsx](app/app/stock/[id].tsx), [recommend.ts](app/features/stock/recommend.ts) and [stock.ts](backend/src/stock.ts).
- **Buy and Paper spot.** On mainnet, Buy gets a Jupiter quote and order through the Worker for the wallet to sign. On devnet, Paper spot records the spot with a memo transaction signed by the wallet. See [trade.tsx](app/app/trade.tsx) and [swap.ts](backend/src/swap.ts).
- **Collection.** Scans, buys and paper spots are saved on the device with the price when you spotted them and the price now. See [features/collection](app/features/collection) and [collection.ts](backend/src/collection.ts).
- **Price alerts.** Set a ±% alert on a Collection item. A background task checks prices and posts a local notification. See [features/alerts](app/features/alerts).
- **Home-screen widget.** An Android widget shows your newest spots with their change and CoinGecko attribution. See [features/widget](app/features/widget).
- **Seeker perks.** The app checks the connected wallet on mainnet for a Seeker Genesis Token and an SKR balance. Holders get the Genesis spotter badge and SKR as the default way to pay. See [features/seeker](app/features/seeker).

## Architecture

```mermaid
flowchart TD
  App["Spotted Android app"] <--> Worker["Cloudflare Worker"]
  Worker <--> Data["CoinGecko and GeckoTerminal"]
  Worker <--> Gemini["Gemini vision"]
  Worker <--> Jupiter["Jupiter Swap API"]
  App <-->|"Mobile Wallet Adapter / Seeker Connect"| Wallet["Android wallet"]
  Wallet <--> Solana["Solana mainnet and devnet"]
```

The Worker keeps the CoinGecko, Gemini and Jupiter API keys server-side. Market data requests use Solana mainnet data regardless of the wallet's selected cluster. Wallet operations use the cluster shown in the Wallet tab.

## Local setup on Windows

1. Install Node.js 22.13 or newer, JDK 17, and Android Studio with Android SDK Platform 37, Build-Tools 37.0.0, Platform-Tools, and NDK `27.1.12297006`. Set `JAVA_HOME` to the JDK folder and `ANDROID_HOME` to the SDK folder.
2. In a PowerShell opened at the repository root, set up the local API and keep its terminal open.

```powershell
Set-Location backend
npm.cmd ci
Copy-Item .dev.vars.example .dev.vars
notepad .dev.vars
npm.cmd run dev
```

Set `COINGECKO_API_KEY` in `.dev.vars` before starting Wrangler. Its local health route is `http://127.0.0.1:8787/health`.

3. Start the Pixel emulator in Android Studio's Device Manager. Confirm that `adb devices` lists it as `device`. Set a screen-lock PIN in the emulator and install and open [Mock MWA Wallet](https://github.com/solana-mobile/mock-mwa-wallet). Tap **Authenticate** in the wallet before signing.
4. In a second PowerShell opened at the repository root, install the app dependencies and run the Android development build.

```powershell
Set-Location app
npm.cmd ci
Copy-Item .env.example .env
npm.cmd run android
```

On the emulator, open **Spot → Search → Tesla**, tap the Tesla result, and check the Solana versions and source links. In **Wallet**, keep **Devnet** selected, connect the test wallet, approve **Sign in to Spotted** or **Sign message**, and request the airdrop. Then approve **Send test transaction** and open the devnet Explorer link. The Android install and wallet tests require a working emulator.

## Environment variables

App variables in `app/.env` are public and end up in the APK, so they never hold a secret.

| Variable | What it does |
| --- | --- |
| `EXPO_PUBLIC_API_BASE_URL` | The Worker the app calls. `.env.example` uses the production Worker; use `http://localhost:8787` with `adb reverse tcp:8787 tcp:8787` for a local Worker. |
| `EXPO_PUBLIC_SOLANA_DEVNET_RPC_URL`, `EXPO_PUBLIC_SOLANA_MAINNET_RPC_URL` | Solana RPC endpoints for each cluster. |
| `EXPO_PUBLIC_APP_URI` | The app identity URI the wallet shows when you connect. It is the HTTPS origin of the Spotted website. |
| `EXPO_PUBLIC_APP_ICON` | The identity icon path, relative to `EXPO_PUBLIC_APP_URI` (`/icon.png`). |

Worker secrets live in `backend/.dev.vars` locally (copy `backend/.dev.vars.example`) and in Wrangler secrets in production: `COINGECKO_API_KEY`, `GEMINI_API_KEY` for photo identification and `JUPITER_API_KEY` for swaps. `VISION_MODEL` in `backend/wrangler.jsonc` selects the Gemini model.

## How Coingecko API is used

- `/search` resolves a search into underlying stocks and coin matches.
- `/rwas/{id}?tokens=true` maps the company to token versions, issuer names, and chain addresses. `/rwas/markets` supplies the tokenized market reference.
- `/coins/markets` supplies version quotes when Solana pricing is unavailable.
- `/onchain/simple/networks/solana/token_price/{addresses}` supplies Solana prices and 24-hour changes. `/onchain/networks/solana/tokens/{mint}`, `/info`, and `/pools` supply token metadata, trust and holder data, and pool liquidity.
- `/rwas/{id}/market_chart` supplies aggregate tokenized price history in milliseconds and USD.

The Worker validates upstream responses, caches data by update frequency, and sets an explicit `Cache-Control` header on every response. Cloudflare rate limits per IP: 120 requests a minute across `/v1`, 20 a minute for swaps and 10 a minute for photo identification. Every screen that shows CoinGecko data shows "Data by CoinGecko API" next to it, and so does the widget. [Live data notes](docs/DATA_NOTES.md)

## How Solana Mobile is used

The official `expo-kit-minimal` template uses Expo Router, Solana Kit, and Seeker Connect's Mobile Wallet Adapter transport. Spotted uses the template provider to connect, restore the saved session, disconnect, sign a sign-in payload, and sign a message. The devnet tools request an airdrop and submit a memo containing `spotted:test:<timestamp>` through the selected wallet. The app checks confirmation and opens the result in Solana Explorer.

## Deploy the Worker

Run these commands from `backend`. Wrangler asks you to log in to your Cloudflare account and enter the production key as a secret.

```powershell
npx.cmd wrangler login
npm.cmd run deploy
npx.cmd wrangler secret put COINGECKO_API_KEY
npx.cmd wrangler secret put GEMINI_API_KEY
npx.cmd wrangler secret put JUPITER_API_KEY
```

Run `npm.cmd run deploy` for later code updates. Update the public app API URL with the `workers.dev` URL printed by Wrangler.

## License

Spotted code is MIT licensed. The Solana Mobile template retains its [Apache 2.0 license](app/LICENSE).
