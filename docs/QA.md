# Spotted QA

## Phase 2 · 11 December 2026

Android checks use `emulator-5554` with Solana's Fake Wallet and the public Spotted Worker. Mainnet checks use unsigned quotes. Devnet transaction checks require Fake Wallet approval in the emulator.

The Android release assembled with `arm64-v8a` and `x86_64` against the production Worker. Android's `apksigner` verified the Spotted release certificate. APK SHA-256 is `c04599fc9288d7dc827acd5179f6c3fb8e1ea92b697eec4b230430a6b983ee67`.

| Check | Result | Evidence |
| --- | --- | --- |
| Fresh install, three onboarding steps, wallet, alerts and Spot | Pass | A clean install of the signed rebuild reached Point, Spot and Own. Fake Wallet authorized on devnet. Android granted notification permission and the app landed on Spot. |
| Pick a real product photo, staged scan, result and stock detail | Pass | The earlier provider error let the user retry. The Tesla badge photo also succeeded on the signed rebuild and showed the price, verdict and seven-day sparkline. “See details” opened Tesla, and Portfolio Spotted showed one scanned Tesla entry. The three-round [vision evaluation](VISION_EVAL.md) still missed the end-to-end threshold. |
| Stock chart range changes, scrub, reference, activity, holders, token and issuer | Pass | All four ranges returned prices. A long press showed the selected time and price over the shaded chart. The fair-price card showed all three values and the sources control. Activity, holders, GT Score, authorities and the xStocks issuer profile loaded. Physical haptics were outside this emulator check. |
| Devnet paper spot, receipt and Spotted entry | Partial | Fake Wallet submitted the Tesla and Apple paper spots to devnet. The public devnet RPC showed that both memos finalized. Spotted could not resolve the devnet RPC host during its confirmation check. The receipt did not open, and Portfolio Spotted still showed only the original camera scan. |
| Mainnet buy quote and empty-wallet guard | Pass | The release app showed an unsigned $5 TSLAx quote and a “Connect wallet” footer with no active mainnet wallet. |
| Empty Owned view and debug public wallet | Partial | The empty test wallet showed “No tokenized stocks yet.” [Live holdings](screenshots/phase2/portfolio-owned-debug-wallet-dark.png) and [holding details](screenshots/phase2/portfolio-holding-sheet-dark.png) showed real balances and thin-exit warnings on the debug build. CoinGecko returned no stock PnL for the sampled wallet, so the app displayed dashes. |
| Sell percentages, receive toggle and quote | Partial | The release sell screen showed four disabled percentage choices while the wallet was unconnected, switched the receive currency between USDC and SOL, and showed the “Connect wallet” guard. The prescribed debug wallet exceeded the $10,000 cap at 25% on its smallest stock position. A separate unsigned TSLAx-to-USDC Worker quote returned HTTP 200 at `2026-12-11T09:11:23Z`. |
| Discover movers, closed-market wording and stock navigation | Pass | Discover displayed “Moving while Wall St sleeps” before Friday's NYSE open. Tapping the Tesla row in “Most traded on Solana” opened the Tesla stock screen. The market-hours suite covers weekends. |
| Profile INR preference and USD trade hint | Pass | INR rendered in Discover and the stock hero, chart, fair-price card, versions and activity. Trade kept the $5 amount with an approximately ₹461.80 hint. The signed rebuild showed INR in both the Spot result price and the compact liquidity label. |
| Airplane mode and recovery | Pass | Discover, Stock, Search, Portfolio and Trade showed a readable connection error and a retry control. After Wi-Fi was restored, Discover refreshed and showed live movers and ranked rows again. |
| Light and dark screenshots | Pass for primary screens | The verified captures below include both themes. The app did not show a paper-spot receipt during the funded retest. |
| Fake Wallet connection | Pass | The devnet Fake Wallet authorization returned to the app and onboarding continued. Fake Wallet displayed “Verification failed” for app identity alongside its authorization controls. |
| Force-stop and restore wallet session | Pass | Force-stopped Spotted, relaunched, and confirmed Profile restored the same connected devnet account without an authorization prompt. |
| Sign in with Solana | Pass | Approved in Fake Wallet. Profile displayed “Signed in to Spotted.” |
| Sign a message | Pass | Approved one message in Fake Wallet. Profile displayed “Message signed.” |
| Decline a wallet request | Pass | Declining in Fake Wallet produced “Request declined” and explained what happened. |
| No wallet installed and recovery | Pass | Disabling Fake Wallet produced “We can’t find your Seeker” and setup guidance. Re-enabling Fake Wallet and authorizing on devnet reconnected the account. |
| Devnet test transaction and Explorer | Pass | Profile's `spotted:test:` memo finalized. “View devnet transaction” opened the matching Solana Explorer page with `cluster=devnet`, Status Success and Finalized confirmation. |

During native compilation, Android reported a startup ANR for the previously installed Spotted debug build at `2026-12-11T09:24:38Z`. The debug holdings captures predate that relaunch. The release wallet sessions returned control to Spotted. Android showed no Fake Wallet ANR in the tested flows.

Mainnet QA used read-only balance checks and quotes. No mainnet transaction was signed or sent.

## Funded devnet retest

The current Fake Wallet was `5EPRFvXZhErrUrRUyQWqqyJPb22PzXWB6tmPHj2sa9rU`. It started the funded retest with 0.5 devnet SOL and ended at 0.499985 devnet SOL. Each successful transaction charged 5,000 lamports. The earlier QA wallet's 0.5 devnet SOL stayed at its original address.

| UTC on 11 December 2026 | Transaction | Result |
| --- | --- | --- |
| 11:43:38 | [Tesla paper spot](https://explorer.solana.com/tx/3yKE3AbmKhuLGv9CfXXgMwnAdscrPLAzEXfJvSXwzTi51wjdZUYbftNN9DHV9hCKpMo5PPQsQVmHtYJjFWvx9FE7?cluster=devnet) | Finalized with the `spotted:v1:paper:TSLAx:` memo. Spotted showed a DNS error while checking confirmation. |
| 11:45:32 | [Profile test memo](https://explorer.solana.com/tx/2DSzULBPxFFfk9cVarA6eGbiGPpovGbdM8WM34rAAUNT9EWSDHiAZNykKyJaeSYRJ42h9c56HVzvzcNih3TBcL3A?cluster=devnet) | Finalized with the `spotted:test:` memo. The link in Profile opened this transaction in Explorer. |
| 11:49:16 | [Independent Apple paper spot](https://explorer.solana.com/tx/3yuYEdMEpLwsydtfNcVFaZdAxzz8A95tYpjuUpWEu9ni2aUtEJPii9NWGe58wQmfKc37YR4qNDgevY132vmHM2oJ?cluster=devnet) | Finalized with the `spotted:v1:paper:AAPLX:` memo. Spotted showed the same DNS error. |

## Test commands

- App TypeScript and Expo lint passed.
- App Vitest passed 135 tests outside the reset-project suite. All 22 failures in the isolated reset-project rerun were Windows `EPERM` errors while symlinking `node_modules`.
- Worker TypeScript and all 94 Worker tests passed.
- Source search found no legacy template markers in the audited app surfaces. The Git history scan matched a dependency integrity hash and found no credentials or secret file paths.

## Screenshot evidence

| Surface | Captures |
| --- | --- |
| Onboarding | `onboarding-dark.png`, `onboarding-light.png`, `onboarding-spot-dark.png`, `onboarding-spot-light.png`, `onboarding-own-light.png` |
| Spot | `spot-dark.png`, `spot-light.png`, `spot-scanning-dark.png`, `spot-result-dark.png`, `spot-result-light.png` |
| Discover | `discover-dark.png`, `discover-light.png`, `discover-recovered-dark.png` |
| Search | `search-dark.png`, `search-light.png` |
| Stock and token | `stock-dark.png`, `stock-light.png`, `stock-scrub-dark.png`, `stock-fair-price-dark.png`, `stock-activity-holders-dark.png`, `stock-issuer-dark.png`, `stock-offline-dark.png`, `token-dark.png`, `token-light.png` |
| Portfolio | `portfolio-empty-dark.png`, `portfolio-empty-light.png`, `portfolio-owned-debug-wallet-dark.png`, `portfolio-holding-sheet-dark.png`, `portfolio-spotted-dark.png`, `portfolio-spotted-light.png`, `stock-sell-visible-debug-wallet-dark.png` |
| Trade | `trade-buy-dark.png`, `trade-buy-light.png`, `trade-inr-dark.png`, `trade-mainnet-quote-dark.png`, `trade-sell-guard-dark.png`, `trade-sell-light.png`, `trade-sell-sol-guard-dark.png`, `trade-devnet-confirmation-error-dark.png` |
| Profile and wallet | `profile-dark.png`, `profile-light.png`, `wallet-missing-dark.png`, `devnet-memo-explorer-dark.png` |

[Phase 2 screenshot directory](screenshots/phase2)

## Attribution audit

| Data surface | Attribution |
| --- | --- |
| Search results | Market |
| Spot stock and coin result sheets | Market and onchain |
| Discover quotes, mood, rankings and recent scans | Market and onchain at the end of the feed |
| Stock hero and chart | Onchain for Solana data, market for the all-chain fallback |
| Stock fair price, sources and ranking | Market on the fair-price card. Market and onchain on ranking. |
| Stock version list | Onchain for Solana versions and market for other chains |
| Stock activity, holders and token details | Onchain in each card |
| Stock issuer | Market |
| Standalone token details | Onchain in the hero, market snapshot and token controls |
| Portfolio Owned and holding details | Onchain in the list and sheet |
| Portfolio Spotted | Onchain in the summary and each priced spot |
| Trade | Onchain with the quote and holdings. Market when showing a reference or currency conversion. |
| Trade receipt | Onchain alongside the price |
| Profile data sources | Market and onchain |
| Android home-screen widget | Inline CoinGecko API credit using the widget text primitive |
