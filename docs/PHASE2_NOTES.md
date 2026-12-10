# Spotted Phase 2

## Local Android test

Use a dedicated Android emulator for Phase 2. Use the serial shown by `adb devices -l` for that emulator. Phase 3 uses `emulator-5554`. Spotted uses Android package `com.jatinvats.spotted`.

1. In `backend/`, copy the credential names from `.dev.vars.example` to the ignored `.dev.vars` file. Set `COINGECKO_API_KEY` and `GEMINI_API_KEY`. Start the local Worker with `npm run dev -- --ip 127.0.0.1 --port 8787`.
2. In the ignored `app/.env` file, set `EXPO_PUBLIC_API_BASE_URL=http://10.0.2.2:8787`. Android emulators use that address to reach the host loopback interface.
3. In `app/`, run `npx expo prebuild --platform android` and set `sdk.dir` in the generated `android/local.properties`. Use the Android SDK under `C:\Users\jatin\dev-tools\android-sdk` and the JDK under `C:\Users\jatin\dev-tools\jdk-17.0.21.1+2`.
4. Run `npx expo run:android --device emulator-5556 --port 8081` when the Phase 2 emulator is on port 5556. Use the actual Phase 2 serial if it differs. To run Metro separately, start it with `npx expo start --dev-client --port 8081` and use `adb -s emulator-5556 reverse tcp:8081 tcp:8081` for a loopback dev-client connection.
5. Open Spot. Before granting camera access, select **Pick a photo** to test the gallery. Then grant camera access and use **Take photo** with the virtual scene. Deny access again in Android app settings to check the permission path.
6. Select a product photo with a visible brand. Open its stock result, check the seven-day chart, expand **Other issuers**, and tap the Buy button to check the shared trade route. Repeat with a recognizable Solana token logo, an ambiguous photo, and the Worker stopped to check retry behavior.

## How Spotted uses CoinGecko

Spotted sends a compressed JPEG to `POST /v1/vision/identify`. The Worker uses Gemini to identify the visible brand or logo and estimate the public parent company, ticker, commodity, or crypto symbol. It limits scans to 10 per IP per minute and accepts JPEGs up to 1.5 MiB. The Worker does not store the image. Gemini uses a private Worker credential and a configurable `VISION_MODEL`, which defaults to `gemini-3.5-flash-lite`.

The Worker uses CoinGecko `/search` to validate the ticker or company against real-world assets classified as stocks. Crypto matches use CoinGecko coin search and `/coins/{id}` for the listed Solana mint. The existing `GET /v1/stock/:query` and `GET /v1/rwa/:id/chart?days=7` provide issuer comparisons and the tokenized market price chart. The reference price is the CoinGecko tokenized market aggregate. For a Solana mint, `GET /v1/onchain/token/:mint` adds GeckoTerminal price, pool liquidity, GT score, and available authority and holder data.

Spotted ranks Solana stock versions that have a price and at least $25,000 of pool liquidity. The ranking weights pool liquidity at 50%, distance from the tokenized market reference at 30%, and GT score at 20%. The Buy button opens the shared trade route.

## Demo-ready brands

These GeckoTerminal Solana pool snapshots, reviewed December 11, 2026, show a USD price and more than $25,000 in liquidity. Pool values change. Confirm the in-app quote before the demo.

| Brand | Token | Observed USD price | Observed pool liquidity | Source |
| --- | --- | ---: | ---: | --- |
| Tesla | TSLAx | $414.90 | $355.47K | [GeckoTerminal pool](https://www.geckoterminal.com/solana/pools/HHQUnUbmWLrYzkscDY1C3deEFbGtiGBGoHjpANogmvum) |
| NVIDIA | NVDAx | $136.18 | $2.43M | [GeckoTerminal pool](https://www.geckoterminal.com/solana/pools/49iMatQtoyabsYAQc8GafVq6aeBFVDxSRH44oiatyyw6) |
| Apple | AAPLx | $344.82 | $275.39K | [GeckoTerminal pool](https://www.geckoterminal.com/solana/pools/CKwJZwm7oj3nu4653N1EpDrqXbXAYXoPFiPeEnLouF8y) |
| Microsoft | MSFTx | $500.33 | $360.21K | [GeckoTerminal pool](https://www.geckoterminal.com/solana/pools/D6bRhQUcR9B7bPbbqgxpE17MjyUjBtr8hHQCcJoHrrv1) |
| Amazon | AMZNx | $250.14 | $411.36K | [GeckoTerminal pool](https://www.geckoterminal.com/solana/pools/6m5aXAve4uh6Kt4ytKyCLWNMjd8PYP5vujwNCtycrUiD) |

## Identification quality

The ten-photo accuracy and latency test is pending until ten labeled real photos can be run through the emulator and local Worker. The project test-photo folder was empty when checked. Mocked cases exercise the request and matching logic.

## Merge notes

- App packages added through Expo SDK 58 are `expo-camera`, `expo-image-picker`, `expo-image-manipulator`, and `react-native-svg`. Regenerate Android after merging. The Worker uses the built-in fetch API and existing Zod dependency.
- Add `GEMINI_API_KEY` to the shared Worker when deploying the merged branch. The tracked Wrangler configuration sets the default Flash model and defines the `VISION_LIMIT` binding with namespace `1002`.
- The Worker entry point imports `vision` and `VisionBindings`, includes the latter in its binding type, and mounts `app.route('/v1/vision', vision)`.
- Both Buy buttons call `tradeHref()`. The route accepts the Solana mint, symbol, and name, plus issuer, RWA ID, and tokenized reference price for stock versions.

## Verification

- Backend TypeScript and all 13 Worker tests passed. The app passed TypeScript and lint. The 39 app tests outside the template reset-script suite passed. The full suite hit Windows symlink permission errors in the reset-script tests.
- Android prebuild and Android JavaScript export completed. The local Wrangler Worker returned HTTP 200 for health and HTTP 400 for a malformed JPEG. It could not connect to the external APIs in this Windows session. With the host proxy, the same Hono market handlers returned two eligible Solana Tesla versions and 169 seven-day chart points. The complete vision handler identified a synthetic Tesla label with Gemini Flash-Lite and matched TSLA through CoinGecko in 19.6 seconds using the host proxy. The BONK token handler returned a live price and pool liquidity using the Solana mint from CoinGecko. Real-photo accuracy remains pending.
- Native installation and the ten-photo identification check remain pending. Hardware acceleration failed for the separate Phase 2 emulator, and the software boot never appeared in ADB. Phase 3 retains emulator-5554.
