import { useRouter } from 'expo-router'
import { PressableScale } from '@/components/ui'
import { Avatar } from '@/components/ui/avatar'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { useSkrName } from '@/features/seeker/use-skr-name'
import { walletDisplayName } from '@/features/seeker/wallet-display'

/** Header button: the wallet avatar, opening Profile. */
export function ProfileButton() {
  const router = useRouter()
  const { account } = useSeekerWallet()
  const name = useSkrName(account?.address)
  const identity = account ? walletDisplayName(account.address, name) : undefined
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={identity ? 'Profile, ' + identity : 'Profile'}
      onPress={() => router.push('/profile')}
      style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: 8 }}
    >
      <Avatar address={account?.address} label="Me" size={32} accessibilityLabel={identity} />
    </PressableScale>
  )
}
