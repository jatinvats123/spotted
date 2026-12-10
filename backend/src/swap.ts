import { Hono } from 'hono'
import { z } from 'zod'
import { ApiError, createCoinGecko, mintPattern, optionalNotFound, priceSchema } from './coingecko'

/**
 * Buying through Jupiter Swap API V2 (`/order` + `/execute`).
 * The app never talks to Jupiter directly: this proxy only routes from a small allowlist of
 * pay tokens into tokens CoinGecko lists, sizes the trade in USD using CoinGecko onchain
 * prices, and keeps an optional Jupiter key server-side.
 */

type Bindings = {
  COINGECKO_API_KEY?: string
  JUPITER_API_KEY?: string
}

export const JUPITER_BASE = 'https://api.jup.ag/swap/v2'

export const PAY_TOKENS = [
  { symbol: 'USDC', mint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', decimals: 6, stable: true },
  { symbol: 'SOL', mint: 'So11111111111111111111111111111111111111112', decimals: 9, stable: false },
  { symbol: 'SKR', mint: 'SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3', decimals: 6, stable: false },
] as const
const payByMint = new Map<string, (typeof PAY_TOKENS)[number]>(PAY_TOKENS.map((t) => [t.mint, t]))

export const MIN_USD = 1
export const MAX_USD = 500
export const DEFAULT_SLIPPAGE_BPS = 50
export const MIN_SLIPPAGE_BPS = 10
export const MAX_SLIPPAGE_BPS = 300

const priceTtl = 60
const metadataTtl = 3600

export type QuoteRequest = {
  inputMint: string
  outputMint: string
  usd: number
  taker?: string
  slippageBps: number
}

export function parseQuoteRequest(query: Record<string, string | undefined>): QuoteRequest {
  const inputMint = query.inputMint ?? ''
  const outputMint = query.outputMint ?? ''
  if (!payByMint.has(inputMint)) throw new ApiError(400, 'invalid_input_token', 'Pay with USDC, SOL or SKR.')
  if (!mintPattern.test(outputMint) || payByMint.has(outputMint)) {
    throw new ApiError(400, 'invalid_output_token', 'Choose a valid token to buy.')
  }
  const usd = Number(query.usd)
  if (!Number.isFinite(usd) || usd < MIN_USD || usd > MAX_USD) {
    throw new ApiError(400, 'invalid_amount', `Enter an amount from $${MIN_USD} to $${MAX_USD}.`)
  }
  const taker = query.taker || undefined
  if (taker !== undefined && !mintPattern.test(taker)) throw new ApiError(400, 'invalid_wallet', 'The wallet address is not valid.')
  const rawSlippage = query.slippageBps ? Number(query.slippageBps) : DEFAULT_SLIPPAGE_BPS
  if (!Number.isFinite(rawSlippage)) throw new ApiError(400, 'invalid_slippage', 'Slippage must be a number.')
  const slippageBps = Math.min(MAX_SLIPPAGE_BPS, Math.max(MIN_SLIPPAGE_BPS, Math.round(rawSlippage)))
  return { inputMint, outputMint, usd: Math.round(usd * 100) / 100, taker, slippageBps }
}

/** USD → smallest unit, rounded down so we never spend more than asked. */
export function usdToBaseUnits(usd: number, tokenPriceUsd: number, decimals: number): bigint {
  if (!(usd > 0) || !(tokenPriceUsd > 0)) return 0n
  const [whole, fraction = ''] = (usd / tokenPriceUsd).toFixed(decimals + 2).split('.')
  return BigInt(whole + fraction.slice(0, decimals).padEnd(decimals, '0'))
}

export function baseUnitsToNumber(raw: string, decimals: number): number {
  const digits = BigInt(raw).toString().padStart(decimals + 1, '0')
  return Number(decimals > 0 ? `${digits.slice(0, -decimals)}.${digits.slice(-decimals)}` : digits)
}

const num = z.union([z.number(), z.string().trim().regex(/^-?\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i).transform(Number)]).nullish()
const amount = z.string().regex(/^\d+$/)

const tokenMetaSchema = z.object({
  data: z.object({
    attributes: z.object({ symbol: z.string(), name: z.string(), decimals: z.number().int().min(0).max(18) }),
  }),
})

export const orderSchema = z.object({
  requestId: z.string().nullish(),
  inAmount: amount.nullish(),
  outAmount: amount.nullish(),
  otherAmountThreshold: amount.nullish(),
  slippageBps: z.number().nullish(),
  priceImpact: num,
  inUsdValue: num,
  outUsdValue: num,
  router: z.string().nullish(),
  routePlan: z.array(z.object({ percent: num, swapInfo: z.object({ label: z.string().nullish() }).nullish() })).nullish(),
  feeBps: z.number().nullish(),
  transaction: z.string().nullish(),
  transactionVersion: z.union([z.number(), z.string()]).nullish(),
  lastValidBlockHeight: z.union([z.number(), z.string()]).nullish(),
  gasless: z.boolean().nullish(),
  errorCode: z.number().nullish(),
  errorMessage: z.string().nullish(),
  error: z.string().nullish(),
})
export type JupiterOrder = z.infer<typeof orderSchema>

export const executeSchema = z.object({
  status: z.string().nullish(),
  signature: z.string().nullish(),
  slot: z.union([z.number(), z.string()]).nullish(),
  code: z.number().nullish(),
  error: z.string().nullish(),
  totalInputAmount: amount.nullish(),
  totalOutputAmount: amount.nullish(),
})

const ORDER_ERRORS: Record<number, { code: string; message: string }> = {
  1: { code: 'insufficient_funds', message: 'Not enough balance for this amount.' },
  2: { code: 'insufficient_sol', message: 'Not enough SOL to pay network fees.' },
  3: { code: 'route_unavailable', message: 'This route is not available right now. Try a different amount.' },
}

export type QuoteContext = {
  request: QuoteRequest
  inputDecimals: number
  outputDecimals: number
  outputSymbol: string
  inputPriceUsd: number
  outputPriceUsd: number | null
}

export function normalizeOrder(order: JupiterOrder, ctx: QuoteContext) {
  const { request } = ctx
  if (!order.outAmount || !order.inAmount || order.outAmount === '0') {
    throw new ApiError(404, 'no_route', order.errorMessage || order.error || 'No route to buy this token right now.')
  }
  const outTokens = baseUnitsToNumber(order.outAmount, ctx.outputDecimals)
  const inUsd = order.inUsdValue ?? baseUnitsToNumber(order.inAmount, ctx.inputDecimals) * ctx.inputPriceUsd
  const failure = order.errorCode ? ORDER_ERRORS[order.errorCode] ?? { code: 'order_error', message: order.errorMessage || 'This order cannot be built right now.' } : null
  const transaction = order.transaction ? order.transaction : null
  return {
    requestId: order.requestId ?? null,
    inputMint: request.inputMint,
    outputMint: request.outputMint,
    outputSymbol: ctx.outputSymbol,
    usd: request.usd,
    inAmount: order.inAmount,
    outAmount: order.outAmount,
    minOutAmount: order.otherAmountThreshold ?? order.outAmount,
    inputDecimals: ctx.inputDecimals,
    outputDecimals: ctx.outputDecimals,
    slippageBps: order.slippageBps ?? request.slippageBps,
    priceImpactPct: order.priceImpact ?? null,
    inUsd,
    outUsd: order.outUsdValue ?? null,
    feeBps: order.feeBps ?? null,
    router: order.router ?? null,
    route: [...new Set((order.routePlan ?? []).map((step) => step.swapInfo?.label).filter((label): label is string => !!label))],
    transaction: failure ? null : transaction,
    transactionVersion: order.transactionVersion == null ? null : Number(order.transactionVersion),
    lastValidBlockHeight: order.lastValidBlockHeight == null ? null : String(order.lastValidBlockHeight),
    gasless: order.gasless ?? false,
    pricing: {
      source: 'geckoterminal' as const,
      inputPriceUsd: ctx.inputPriceUsd,
      outputPriceUsd: ctx.outputPriceUsd,
      executionPriceUsd: outTokens > 0 ? inUsd / outTokens : null,
    },
    error: failure,
  }
}
export type NormalizedQuote = ReturnType<typeof normalizeOrder>

async function jupiter<T>(key: string | undefined, path: string, schema: z.ZodType<T>, init: RequestInit & { timeoutMs: number }): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (init.body) headers['Content-Type'] = 'application/json'
  if (key) headers['x-api-key'] = key
  let response: Response
  try {
    response = await fetch(JUPITER_BASE + path, { ...init, headers, signal: AbortSignal.timeout(init.timeoutMs) })
  } catch (error) {
    if (error instanceof Error && error.name === 'TimeoutError') throw new ApiError(504, 'swap_timeout', 'The swap service took too long to respond.')
    throw new ApiError(502, 'swap_unavailable', 'Could not reach the swap service.')
  }
  if (response.status === 429) throw new ApiError(503, 'swap_busy', 'The swap service is busy. Try again in a moment.')
  if (response.status === 401 || response.status === 403) throw new ApiError(503, 'swap_access', 'Buying is temporarily unavailable.')
  const raw: unknown = await response.json().catch(() => null)
  if (response.status >= 400 && response.status < 500) {
    const message = (raw as { error?: unknown } | null)?.error
    throw new ApiError(400, 'swap_rejected', typeof message === 'string' && message.length < 300 ? message : 'The swap request was rejected.')
  }
  const result = schema.safeParse(raw)
  // Jupiter returns 500 with a signature when a transaction may have landed; let the caller see it.
  if (!response.ok && !result.success) throw new ApiError(502, 'swap_error', 'The swap service returned an error.')
  if (!result.success) throw new ApiError(502, 'swap_format', 'The swap response could not be read.')
  return result.data
}

export function pickPrice(prices: z.infer<typeof priceSchema> | undefined, mint: string): number | null {
  const value = prices?.data.attributes.token_prices[mint]
  return typeof value === 'number' && value > 0 ? value : null
}

const executeBody = z.object({
  signedTransaction: z.string().min(100).max(12000).regex(/^[A-Za-z0-9+/]+={0,2}$/),
  requestId: z.string().min(1).max(200),
  lastValidBlockHeight: z.union([z.string(), z.number()]).optional(),
})

export const swap = new Hono<{ Bindings: Bindings }>()

swap.get('/quote', async (c) => {
  const request = parseQuoteRequest(c.req.query())
  const pay = payByMint.get(request.inputMint)!
  const get = createCoinGecko(c.env.COINGECKO_API_KEY, new URL(c.req.url).origin, c.executionCtx)
  const [prices, outToken] = await Promise.all([
    optionalNotFound(get(`/onchain/simple/networks/solana/token_price/${request.inputMint},${request.outputMint}`, priceSchema, priceTtl)),
    optionalNotFound(get('/onchain/networks/solana/tokens/' + request.outputMint, tokenMetaSchema, metadataTtl)),
  ])
  if (!outToken) throw new ApiError(404, 'unknown_token', "This token isn't listed on CoinGecko, so Spotted won't route to it.")
  const inputPriceUsd = pickPrice(prices, request.inputMint) ?? (pay.stable ? 1 : null)
  if (inputPriceUsd === null) throw new ApiError(503, 'price_unavailable', `${pay.symbol} price is unavailable. Try USDC.`)
  const amountIn = usdToBaseUnits(request.usd, inputPriceUsd, pay.decimals)
  if (amountIn <= 0n) throw new ApiError(400, 'invalid_amount', 'That amount is too small.')

  const query = new URLSearchParams({
    inputMint: request.inputMint,
    outputMint: request.outputMint,
    amount: amountIn.toString(),
    slippageBps: String(request.slippageBps),
  })
  if (request.taker) query.set('taker', request.taker)
  const order = await jupiter(c.env.JUPITER_API_KEY, '/order?' + query.toString(), orderSchema, { method: 'GET', timeoutMs: 12000 })

  return c.json(normalizeOrder(order, {
    request,
    inputDecimals: pay.decimals,
    outputDecimals: outToken.data.attributes.decimals,
    outputSymbol: outToken.data.attributes.symbol,
    inputPriceUsd,
    outputPriceUsd: pickPrice(prices, request.outputMint),
  }))
})

swap.post('/execute', async (c) => {
  const parsed = executeBody.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) throw new ApiError(400, 'invalid_transaction', 'The signed transaction is missing or invalid.')
  const body: Record<string, string> = { signedTransaction: parsed.data.signedTransaction, requestId: parsed.data.requestId }
  if (parsed.data.lastValidBlockHeight !== undefined) body.lastValidBlockHeight = String(parsed.data.lastValidBlockHeight)
  const result = await jupiter(c.env.JUPITER_API_KEY, '/execute', executeSchema, {
    method: 'POST',
    body: JSON.stringify(body),
    timeoutMs: 60000,
  })
  return c.json({
    status: result.status === 'Success' ? 'success' : 'failed',
    signature: result.signature ?? null,
    code: result.code ?? null,
    error: result.status === 'Success' ? null : result.error ?? 'The transaction did not land. Try again.',
    totalInputAmount: result.totalInputAmount ?? null,
    totalOutputAmount: result.totalOutputAmount ?? null,
  })
})
