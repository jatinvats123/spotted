import { Hono } from 'hono'
import { z } from 'zod'
import { ApiError } from './coingecko'

const signaturePattern = /^[1-9A-HJ-NP-Za-km-z]{64,88}$/
const devnetRpc = 'https://api.devnet.solana.com'
const mainnetRpc = 'https://api.mainnet-beta.solana.com'
const publicDevnetFallback = 'https://solana-devnet.api.onfinality.io/public'
const secondDevnetFallback = 'https://solana-devnet.gateway.tatum.io'
const rpcResponse = z.object({
  result: z.object({ value: z.tuple([z.object({
    confirmationStatus: z.enum(['confirmed', 'finalized', 'processed']).nullish(),
    err: z.unknown(),
  }).nullable()]) }),
})

export type SignatureBindings = { MAINNET_RPC_URL?: string; DEVNET_RPC_FALLBACK_URL?: string }

export const signatureStatus = new Hono<{ Bindings: SignatureBindings }>()

async function lookupSignature(url: string, sig: string, timeout: number) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getSignatureStatuses', params: [[sig], { searchTransactionHistory: true }] }),
    signal: AbortSignal.timeout(timeout),
  })
  if (!response.ok) throw new Error('Solana RPC unavailable')
  const [entry] = rpcResponse.parse(await response.json()).result.value
  return entry
}

function retryDevnetSignature(sig: string, configured: string | undefined) {
  if (configured) return lookupSignature(configured, sig, 4500)
  return lookupSignature(publicDevnetFallback, sig, 2500).catch(() => lookupSignature(secondDevnetFallback, sig, 2000))
}

signatureStatus.get('/signature/:sig', async (c) => {
  const sig = c.req.param('sig')
  const cluster = c.req.query('cluster')
  c.header('Cache-Control', 'no-store')
  if (!signaturePattern.test(sig) || (cluster !== 'devnet' && cluster !== 'mainnet')) {
    throw new ApiError(400, 'invalid_signature_query', 'Enter a Solana signature and a devnet or mainnet cluster.')
  }

  try {
    const entry = cluster === 'mainnet'
      ? await lookupSignature(c.env.MAINNET_RPC_URL || mainnetRpc, sig, 7000)
      : await lookupSignature(devnetRpc, sig, 2500).catch(() => retryDevnetSignature(sig, c.env.DEVNET_RPC_FALLBACK_URL))
    const err = entry?.err ?? null
    return c.json({ status: err !== null ? 'failed' : entry?.confirmationStatus ?? 'unknown', err })
  } catch {
    throw new ApiError(502, 'solana_rpc_unavailable', 'Could not check the transaction on Solana. Try again shortly.')
  }
})
