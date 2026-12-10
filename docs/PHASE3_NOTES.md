# Phase 3 notes (Claude, branch `phase-3`)

## What Phase 3 adds

- **Buy flow (mainnet):** stock screen → `tradeHref()` → `/trade`.
  1. Pick an amount ($1/$5/$10/$25 or custom, $1–$500), a pay token (USDC, SOL or **SKR**) and a max slippage (0.5/1/2%).
  2. Live quote, refreshed every 15 s.
  3. Final order → Mobile Wallet Adapter `signTransactions` → Jupiter `/execute` → receipt with a Solscan link.
- **Paper spot (devnet):** the same screen in devnet mode. Live mainnet quote, then a Memo transaction on devnet signed through MWA: `spotted:v1:paper:{symbol}:{mint}:{priceUsd}:{unixTs}`. Confirmed, then an Explorer link. This is the judges' no-money path.
- **Safety:**
  - pay-token allowlist; the output token must be listed on CoinGecko
  - slippage clamped to 10–300 bps; USD bounds
  - price-impact warning above 1%, block above 5%
  - premium warning when paying more than 2% above reference
  - balance check, with SOL fee reserve
  - one-time notice that tokenized stocks aren't for US persons (AsyncStorage)

## Jupiter decision

- Uses **Swap API V2** (`https://api.jup.ag/swap/v2`), launched March 2026.
- **`/order` returns a ready-to-sign base64 transaction** when `taker` is sent. **`/execute`** lands it, including RFQ/JupiterZ routes that need a market-maker co-signature, which is why the app uses `signTransactions` and not `signAndSendTransactions`.
- Legacy Metis `/swap/v1` and Ultra still exist, but V2 is the recommended path for new integrations.
- `maxSupportedTransactionVersion` is left at the default `0` (v0 transactions), which MWA wallets support. Solana "transaction v1" (Oct 2026) is opt-in and not needed.
- **Keyless works** (per-IP limits). The Worker sends `x-api-key` when the `JUPITER_API_KEY` secret is set. Recommended for production, because all Worker traffic shares Cloudflare egress IPs.
- **Verified on 10 Dec 2026** (local `wrangler dev` → real CoinGecko + Jupiter):
  - USDC, SOL and SKR → TSLAx all route. TSLAx is Token-2022 with a transfer hook, permanent delegate and default account state.
  - $5 USDC → 0.01422 TSLAx at $351.73 vs GeckoTerminal $351.10. Impact 0.11%, routed via BinaryFi.
  - A SOL → TSLAx order built for a real mainnet wallet passed `simulateTransaction`: `err: null`, 263,887 CU, including creation of the Token-2022 account. **No transaction was signed or sent.**

## Endpoints added (backend/src/swap.ts, mounted at `/v1/swap`)

| Route | What it does |
|---|---|
| `GET /v1/swap/quote?inputMint&outputMint&usd&taker?&slippageBps?` | CoinGecko onchain price of the pay token → USD sized into base units → Jupiter `/order`. Returns a normalized quote: amounts, decimals, min received, price impact, route labels, fee, `transaction` (only with `taker`), `requestId`, `pricing` (input/output GeckoTerminal price, execution price), and `error` (insufficient funds / SOL). |
| `POST /v1/swap/execute { signedTransaction, requestId, lastValidBlockHeight? }` | Forwards to Jupiter `/execute`. Returns `{ status, signature, code, error, totalInputAmount, totalOutputAmount }`. |

CoinGecko endpoints newly used:
- `/onchain/simple/networks/solana/token_price/{payMint},{outputMint}` for USD sizing and the execution-vs-market comparison
- `/onchain/networks/solana/tokens/{mint}` for decimals, symbol, and as the "listed on CoinGecko" gate

## Env vars / secrets

- `JUPITER_API_KEY`: optional Worker secret (free server key from portal.jup.ag). Without it, requests are keyless.
- No new app env vars. The app reuses `EXPO_PUBLIC_API_BASE_URL`.
- No new dependencies (app or backend).

## Files (all Phase 3-owned)

- `backend/src/swap.ts`, `backend/test/swap.test.ts`, `backend/test/fixtures/jupiter-order.json`
- `backend/src/index.ts`: **2 lines only:** `import { swap } from './swap'` and `app.route('/v1/swap', swap)` (before `notFound`)
- `app/app/trade.tsx`
- `app/features/trade/`: `amounts`, `tokens`, `memo`, `confirm`, `trade-safety`, `trade-ui`, `use-pay-balances` (+ tests)
- `app/services/trade-api.ts`
- `app/components/seeker-wallet-provider.tsx`: adds `signTransaction(bytes)` (MWA `signTransactions`)

## For Phase 4

`PaperSpot` (in `features/trade/memo.ts`) is the record to persist in the collection:
`{ symbol, mint, priceUsd, unixTs, signature, cluster }`.

## README-ready: "How Solana Mobile is used"

- **Mobile Wallet Adapter via Seeker Connect** (`@solana-mobile/seeker-connect-react-native`):
  - connect / restore / disconnect
  - Sign-In With Solana
  - `signMessages`
  - `signAndSendTransactions` (devnet memo paper spot)
  - `signTransactions` (mainnet Jupiter orders, landed by Jupiter `/execute`)
- **Buy a tokenized stock in two taps:** quote sized in USD with CoinGecko prices, routed by Jupiter, signed in the user's own wallet. Keys never leave the wallet.
- **Paper spot on devnet:** every spot can be recorded on-chain as a Memo transaction with no money at risk, so anyone can try it.
- **SKR as a payment option:** Seeker owners can buy stocks with the Seeker token directly.

## Test script for a real mainnet buy (user, own phone, own wallet)

1. Wallet holds at least $2 of USDC plus about 0.01 SOL for fees, on mainnet.
2. Spotted → Wallet tab → Mainnet → Connect.
3. Search "Tesla" → TSLAx → Buy → $1 → USDC → read the quote → "I understand" → Buy.
4. Approve in the wallet → receipt → open Solscan → check TSLAx arrived in the wallet.

## Phase 1 verification

See the "Phase 1 verification" section below, filled in after the emulator run.
