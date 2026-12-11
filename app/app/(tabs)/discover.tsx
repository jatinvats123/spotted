import { useRouter } from 'expo-router'
import { ScanLine } from 'lucide-react-native'
import { ProfileButton } from '@/components/navigation/profile-button'
import { AppHeader, Button, EmptyState, Screen } from '@/components/ui'

export default function DiscoverScreen() {
  const router = useRouter()
  return (
    <Screen insetBottom={false} header={<AppHeader large title="Discover" right={<ProfileButton />} />}>
      <EmptyState
        icon={ScanLine}
        title="Point your camera at a product"
        body="Spotted finds the company behind it and every tokenized version of its stock on Solana."
        action={<Button title="Open camera" icon={ScanLine} onPress={() => router.navigate('/spot')} />}
      />
    </Screen>
  )
}
