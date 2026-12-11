import { Hono } from 'hono'
import { z } from 'zod'
import { ApiError } from './coingecko'

const signaturePattern = /^[1-9A-HJ-NP-Za-km-z]{64,88}$/
const rpcResponse = z.object({
  result: z.object({ value: z.tuple([z.object({
    confirmationStatus: z.enum(['confirmed', 'finalized', 'processed']).nullish(),
    err: z.unknown(),
  }).nullable()]) }),
})

export const signatureStatus = new Hono<{ Bindings: { MAINNET_RPC_URL?: string } }>()

signatureStatus.get('/signature/:sig', async (c) => {
  const sig = c.req.param('sig')
  const cluster = c.req.query('cluster')
  c.header('Cache-Control', 'no-store')
  if (!signaturePattern.test(sig) || (cluster !== 'devnet' && cluster !== 'mainnet')) {
    throw new ApiError(400, 'invalid_signature_query', 'Enter a Solana signature and a devnet or mainnet cluster.')
  }

  const url = cluster === 'devnet' ? 'https://api.devnet.solana.com' : c.env.MAINNET_RPC_URL || 'https://api.mainnet-beta.solana.com'
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getSignatureStatuses', params: [[sig], { searchTransactionHistory: true }] }),
      signal: AbortSignal.timeout(7000),
    })
    if (!response.ok) throw new Error('Solana RPC unavailable')
    const [entry] = rpcResponse.parse(await response.json()).result.value
    const err = entry?.err ?? null
    return c.json({ status: err !== null ? 'failed' : entry?.confirmationStatus ?? 'unknown', err })
  } catch {
    throw new ApiError(502, 'solana_rpc_unavailable', 'Could not check the transaction on Solana. Try again shortly.')
  }
})
