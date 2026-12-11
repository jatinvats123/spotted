import { useRouter } from 'expo-router'
import { PressableScale } from '@/components/ui'
import { Avatar } from '@/components/ui/avatar'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'

/** Header button: the wallet avatar, opening Profile. */
export function ProfileButton() {
  const router = useRouter()
  const { account } = useSeekerWallet()
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel="Profile"
      onPress={() => router.push('/profile')}
      style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: 8 }}
    >
      <Avatar address={account?.address} label="Me" size={32} />
    </PressableScale>
  )
}
