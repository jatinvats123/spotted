import type { PropsWithChildren, ReactNode } from 'react'
import { RefreshControl, ScrollView, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useTheme } from '@/constants/spotted-theme'
import { StickyActionBar } from './sticky-action-bar'

export function Screen({
  children, scroll = true, refresh, header, footer, insetBottom = true,
}: PropsWithChildren<{
  scroll?: boolean
  refresh?: { active: boolean; run: () => void }
  header?: ReactNode
  footer?: ReactNode
  /** Pad the footer for the gesture bar; tab screens leave this to the tab bar. */
  insetBottom?: boolean
}>) {
  const { colors, space } = useTheme()
  const body = { padding: space.l, gap: space.l }
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: colors.background }}>
      {header}
      {scroll ? (
        <ScrollView
          style={{ flex: 1 }}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[body, { paddingBottom: space.xxxl }]}
          refreshControl={refresh ? <RefreshControl refreshing={refresh.active} onRefresh={refresh.run} tintColor={colors.accent} colors={[colors.onAccent]} progressBackgroundColor={colors.accent} /> : undefined}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1 }, body]}>{children}</View>
      )}
      {footer ? <StickyActionBar insetBottom={insetBottom}>{footer}</StickyActionBar> : null}
    </SafeAreaView>
  )
}
