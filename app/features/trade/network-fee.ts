import { signature as toSignature } from '@solana/kit'
import type { Client } from '@wallet-ui/react-native-kit'

/** The fee a landed transaction paid, in SOL. Null when the RPC hasn't indexed it yet. */
export async function fetchNetworkFeeSol(client: Client, signature: string): Promise<number | null> {
  const tx = await client.rpc
    .getTransaction(toSignature(signature), { maxSupportedTransactionVersion: 0, encoding: 'json', commitment: 'confirmed' })
    .send()
  const fee = tx?.meta?.fee
  return fee === undefined || fee === null ? null : Number(fee) / 1e9
}
