import { shortAddress } from '@/components/ui/format'

export function walletDisplayName(address: string, skr: string | null): string {
  return skr?.trim() || shortAddress(address)
}
