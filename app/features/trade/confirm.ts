import { signature as toSignature } from '@solana/kit'
import type { Client } from '@wallet-ui/react-native-kit'

/** Poll until the signature is confirmed. Resolves false if it is still pending after the timeout. */
export async function waitForConfirmation(client: Client, signature: string, timeoutMs = 45_000): Promise<boolean> {
  const id = toSignature(signature)
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const { value } = await client.rpc.getSignatureStatuses([id], { searchTransactionHistory: true }).send()
    const status = value[0]
    if (status?.err) throw new Error('The transaction failed on-chain. Check it on the explorer.')
    if (status?.confirmationStatus === 'confirmed' || status?.confirmationStatus === 'finalized') return true
    await new Promise((resolve) => setTimeout(resolve, 1500))
  }
  return false
}
