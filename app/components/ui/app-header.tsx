import { useRouter } from 'expo-router'
import { ChevronLeft } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { useTheme } from '@/constants/spotted-theme'
import { IconButton } from './icon-button'
import { H1, Title } from './text'

export function AppHeader({
  title, back = false, right, large = false, onBack,
}: { title?: string; back?: boolean; right?: ReactNode; large?: boolean; onBack?: () => void }) {
  const router = useRouter()
  const { space } = useTheme()
  const goBack = onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/')))
  const showRow = back || right || (title && !large)
  return (
    <View style={{ gap: space.xs }}>
      {showRow ? (
        <View style={{ height: 56, flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
          {back ? <IconButton icon={ChevronLeft} label="Back" onPress={goBack} size={44} /> : <View style={{ width: space.s }} />}
          <View style={{ flex: 1, minWidth: 0 }}>
            {title && !large ? <Title numberOfLines={1}>{title}</Title> : null}
          </View>
          {right}
        </View>
      ) : null}
      {large && title ? <H1 style={{ paddingHorizontal: space.l, paddingTop: showRow ? 0 : space.l }}>{title}</H1> : null}
    </View>
  )
}
