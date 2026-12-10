import type { PropsWithChildren } from 'react'
import { View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTheme } from '@/constants/spotted-theme'

export function StickyActionBar({ children, insetBottom = true }: PropsWithChildren<{ insetBottom?: boolean }>) {
  const { colors, space } = useTheme()
  const insets = useSafeAreaInsets()
  return (
    <View style={{
      paddingHorizontal: space.l, paddingTop: space.m, paddingBottom: (insetBottom ? insets.bottom : 0) + space.m, gap: space.s,
      backgroundColor: colors.background, borderTopWidth: 1, borderTopColor: colors.hairline,
    }}>
      {children}
    </View>
  )
}
