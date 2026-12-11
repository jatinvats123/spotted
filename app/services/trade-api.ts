/** Client for the Worker's `/v1/swap/*` routes (Jupiter Swap API V2 behind our proxy). */

export interface SwapQuote {
  requestId: string | null
  inputMint: string
  outputMint: string
  outputSymbol: string
  usd: number
  inAmount: string
  outAmount: string
  minOutAmount: string
  inputDecimals: number
  outputDecimals: number
  slippageBps: number
  /** Percent (not a fraction). Jupiter reports negative values for unfavourable impact. */
  priceImpactPct: number | null
  inUsd: number
  outUsd: number | null
  feeBps: number | null
  router: string | null
  route: string[]
  /** Base64 transaction, only present when a wallet address was sent and the order is buildable. */
  transaction: string | null
  transactionVersion: number | null
  lastValidBlockHeight: string | null
  gasless: boolean
  pricing: {
    source: 'geckoterminal'
    inputPriceUsd: number
    outputPriceUsd: number | null
    executionPriceUsd: number | null
  }
  error: { code: string; message: string } | null
}

export interface SwapResult {
  status: 'success' | 'failed'
  signature: string | null
  code: number | null
  error: string | null
  totalInputAmount: string | null
  totalOutputAmount: string | null
}

/** A buy is sized in USD; a sell (stock → USDC or SOL) by `amount`, the stock's raw base units. */
export type QuoteInput = {
  inputMint: string
  outputMint: string
  taker?: string
  slippageBps?: number
} & ({ usd: number; amount?: undefined } | { amount: string; usd?: undefined })

const base = (process.env.EXPO_PUBLIC_API_BASE_URL ?? 'http://10.0.2.2:8787').replace(/\/+$/, '')

export class TradeApiError extends Error {
  constructor(readonly code: string, message: string) {
    super(message)
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(base + path, init)
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') throw error
    throw new TradeApiError('network', 'Could not reach Spotted. Check your connection.')
  }
  const body: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const failure = (body as { error?: { code?: string; message?: string } } | null)?.error
    throw new TradeApiError(failure?.code ?? 'request_failed', failure?.message ?? 'The request failed. Try again.')
  }
  return body as T
}

export function getSwapQuote(input: QuoteInput, signal?: AbortSignal) {
  const query = new URLSearchParams({ inputMint: input.inputMint, outputMint: input.outputMint })
  if (input.amount !== undefined) query.set('amount', input.amount)
  else query.set('usd', String(input.usd))
  if (input.taker) query.set('taker', input.taker)
  if (input.slippageBps) query.set('slippageBps', String(input.slippageBps))
  return request<SwapQuote>('/v1/swap/quote?' + query.toString(), { signal })
}

export function executeSwap(body: { signedTransaction: string; requestId: string; lastValidBlockHeight?: string | null }) {
  const payload: Record<string, string> = { signedTransaction: body.signedTransaction, requestId: body.requestId }
  if (body.lastValidBlockHeight) payload.lastValidBlockHeight = body.lastValidBlockHeight
  return request<SwapResult>('/v1/swap/execute', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
}

export function getSignatureStatus(signature: string, cluster: 'devnet' | 'mainnet', signal: AbortSignal) {
  return request<{ status: 'confirmed' | 'finalized' | 'processed' | 'failed' | 'unknown'; err: unknown }>(
    `/v1/solana/signature/${encodeURIComponent(signature)}?cluster=${cluster}`,
    { signal },
  )
}
