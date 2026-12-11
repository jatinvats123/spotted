import { signature as toSignature } from '@solana/kit'
import type { Client } from '@wallet-ui/react-native-kit'
import type { NewSpot, SpotStatus } from '@/features/collection/types'
import type { CollectionContextValue } from '@/features/collection/collection-provider'
import { getSignatureStatus } from '@/services/trade-api'

class TransactionFailedError extends Error {}

export async function waitForConfirmation(client: Client, signature: string, cluster: 'devnet' | 'mainnet', timeoutMs = 60_000): Promise<'confirmed' | 'pending'> {
  const id = toSignature(signature)
  const deadline = Date.now() + timeoutMs
  let consecutiveErrors = 0
  let useWorker = false
  while (Date.now() < deadline) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), Math.min(8000, deadline - Date.now()))
    let status: string | null | undefined
    let failed = false
    try {
      if (useWorker) {
        const result = await getSignatureStatus(signature, cluster, controller.signal)
        status = result.status
        failed = status === 'failed'
      } else {
        const { value } = await client.rpc.getSignatureStatuses([id], { searchTransactionHistory: true }).send({ abortSignal: controller.signal })
        status = value[0]?.confirmationStatus
        failed = value[0]?.err != null
      }
      consecutiveErrors = 0
    } catch {
      consecutiveErrors++
      if (consecutiveErrors >= 2) useWorker = true
    } finally {
      clearTimeout(timer)
    }
    if (failed) throw new TransactionFailedError('The transaction failed on-chain. Check it on the explorer.')
    if (status === 'confirmed' || status === 'finalized') return 'confirmed'
    const delay = Math.min(consecutiveErrors >= 2 ? 3000 : 1500, deadline - Date.now())
    if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay))
  }
  return 'pending'
}

export async function trackSubmittedSpot(
  collection: Pick<CollectionContextValue, 'add' | 'setStatus'>,
  spot: NewSpot,
  onConfirming: () => void,
  confirm: () => Promise<'confirmed' | 'pending'>,
): Promise<SpotStatus> {
  const record = collection.add({ ...spot, status: 'pending' })
  onConfirming()
  let status: SpotStatus
  try {
    status = await confirm()
  } catch (error) {
    if (!(error instanceof TransactionFailedError)) throw error
    status = 'failed'
  }
  if (status !== 'pending') collection.setStatus(record.id, status)
  return status
}
