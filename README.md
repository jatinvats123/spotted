# Spotted

Find and compare tokenized stocks on Solana by company name.

Spotted is an Android app for the Long Tail Seeker Mobile Apps hackathon. Phase 1 provides manual company search, a tokenized-stock comparison, and devnet wallet tools. The hackathon build window started on December 1, 2026.

## Phase 1 architecture

```mermaid
flowchart TD
  App["Spotted Android app"] <--> Worker["Cloudflare Worker"]
  Worker <--> Data["CoinGecko and GeckoTerminal"]
  App <-->|"Mobile Wallet Adapter"| Wallet["Android wallet"]
  Wallet <--> Solana["Solana devnet"]
```

The Worker keeps the CoinGecko API key server-side. Market data requests use Solana mainnet data regardless of the wallet's selected cluster. Wallet operations use the cluster shown in the Wallet tab.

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

On the emulator, open **Spot → Search instead → Tesla**, tap the Tesla result, and check the Solana versions and source links. In **Wallet**, keep **Devnet** selected, connect the test wallet, approve **Sign in to Spotted** or **Sign message**, and request the airdrop. Then approve **Send test transaction** and open the devnet Explorer link. The Android install and wallet tests require a working emulator.

## Environment variables

Set `EXPO_PUBLIC_API_BASE_URL` to the deployed Worker URL for a remote build. The included local value routes an Android emulator to the Windows host. The public RPC variables control the devnet and mainnet endpoints. Set `EXPO_PUBLIC_APP_URI` and `EXPO_PUBLIC_APP_ICON` to the public app's HTTPS origin and relative icon path when publishing.

Use `backend/.dev.vars.example` to create `backend/.dev.vars` and set `COINGECKO_API_KEY` locally. The real key belongs in a Worker secret for deployment.

## How Coingecko API is used

- `/search` resolves a search into underlying stocks and coin matches.
- `/rwas/{id}?tokens=true` maps the company to token versions, issuer names, and chain addresses. `/rwas/markets` supplies the tokenized market reference.
- `/coins/markets` supplies version quotes when Solana pricing is unavailable.
- `/onchain/simple/networks/solana/token_price/{addresses}` supplies Solana prices and 24-hour changes. `/onchain/networks/solana/tokens/{mint}`, `/info`, and `/pools` supply token metadata, trust and holder data, and pool liquidity.
- `/rwas/{id}/market_chart` supplies aggregate tokenized price history in milliseconds and USD.

The Worker validates upstream responses, caches data by update frequency, and applies a per-IP Cloudflare rate limit. The rate limit protects API credits at a basic level. [Live data notes](docs/DATA_NOTES.md)

## How Solana Mobile is used

The official `expo-kit-minimal` template uses Expo Router, Solana Kit, and Seeker Connect's Mobile Wallet Adapter transport. Spotted uses the template provider to connect, restore the saved session, disconnect, sign a sign-in payload, and sign a message. The devnet tools request an airdrop and submit a memo containing `spotted:test:<timestamp>` through the selected wallet. The app checks confirmation and opens the result in Solana Explorer.

## Deploy the Worker

Run these commands from `backend`. Wrangler asks you to log in to your Cloudflare account and enter the production key as a secret.

```powershell
npx.cmd wrangler login
npm.cmd run deploy
npx.cmd wrangler secret put COINGECKO_API_KEY
```

Run `npm.cmd run deploy` for later code updates. Update the public app API URL with the `workers.dev` URL printed by Wrangler.

## Screenshots

Screenshots will be added after the Android build runs.

## License

Spotted code is MIT licensed. The Solana Mobile template retains its [Apache 2.0 license](app/LICENSE).
