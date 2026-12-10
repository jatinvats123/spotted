# Spotted

Find and compare tokenized stocks on Solana by company name.

Spotted is an Android app for the Long Tail Seeker Mobile Apps hackathon. Phase 1 starts with manual company search and a devnet wallet flow. The repository currently contains the native app scaffold.

## Phase 1 architecture

```mermaid
flowchart TD
  App["Spotted Android app"] <--> Worker["Cloudflare Worker"]
  Worker <--> Data["CoinGecko and GeckoTerminal"]
  App <-->|"Mobile Wallet Adapter"| Wallet["Android wallet"]
  Wallet <--> Solana["Solana devnet"]
```

The Worker and live search are pending verification with a CoinGecko Analyst key.

## Local setup on Windows

1. Install Node.js 22.13 or newer, a JDK 17, and Android Studio with Android SDK Platform 37 and Android SDK Platform-Tools. Set `JAVA_HOME` to the JDK folder and `ANDROID_HOME` to the SDK folder.
2. Start an Android device in Android Studio's Device Manager. Confirm that `adb devices` lists it as `device`.
3. In PowerShell, switch to the `app` directory, install dependencies, and run the development build.

```powershell
Set-Location app
npm.cmd ci
npm.cmd run android
```

## Environment variables

Copy `app/.env.example` to `app/.env` when the Worker is available. `EXPO_PUBLIC_API_BASE_URL` is the public Worker URL. The two public RPC settings are intended for the devnet and mainnet endpoints.

Use `backend/.dev.vars.example` to create `backend/.dev.vars` and set `COINGECKO_API_KEY` locally. The real key belongs in a Worker secret for deployment.

## How Coingecko API is used

The API investigation is pending live Analyst responses. App code currently makes no CoinGecko requests.

## How Solana Mobile is used

The official `expo-kit-minimal` template uses Expo Router, Solana Kit, and a Seeker Connect wallet provider. The provider exposes session restoration, signing, and transaction submission. Spotted's wallet flow is pending emulator verification.

## Screenshots

Screenshots will be added after the Android build runs.

## License

Spotted code is MIT licensed. The Solana Mobile template retains its [Apache 2.0 license](app/LICENSE).
