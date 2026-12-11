import * as Haptics from 'expo-haptics'
import type { BottomTabBarProps } from 'expo-router/tabs'
import { ChartPie, Compass, type LucideIcon, ScanLine } from 'lucide-react-native'
import { Pressable, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTheme } from '@/constants/spotted-theme'
import { PressableScale } from '@/components/ui'

const SIDE_TABS: Record<string, { label: string; icon: LucideIcon }> = {
  discover: { label: 'Discover', icon: Compass },
  portfolio: { label: 'Portfolio', icon: ChartPie },
}
const CENTRE = 'spot'
const SHUTTER = 64
const RAISE = 14

/** Discover · centre Spot shutter · Portfolio. Hidden routes (collection, wallet) are skipped. */
export function SpottedTabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const { colors, space, type } = useTheme()
  const insets = useSafeAreaInsets()

  function go(key: string, focused: boolean) {
    const event = emitter.emit({ type: 'tabPress', target: key, canPreventDefault: true })
    if (focused || event.defaultPrevented) return
    void Haptics.selectionAsync().catch(() => undefined)
    navigateToTab(key)
  }

  const routes = state.routes.filter((route) => route.name === CENTRE || route.name in SIDE_TABS)
  const ordered = ['discover', CENTRE, 'portfolio'].map((name) => routes.find((r) => r.name === name)).filter((r) => !!r)

  return (
    <View
      style={{
        flexDirection: 'row', alignItems: 'flex-start', height: 64 + insets.bottom, paddingBottom: insets.bottom,
        backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.hairline,
      }}
    >
      {ordered.map((route) => {
        const index = state.routes.findIndex((r) => r.key === route.key)
        const focused = state.index === index
        if (route.name === CENTRE) {
          return (
            <View key={route.key} style={{ flex: 1, alignItems: 'center' }}>
              <PressableScale
                accessibilityRole="tab"
                accessibilityLabel="Spot with camera"
                accessibilityState={{ selected: focused }}
                onPress={() => go(route.key, focused)}
                style={{
                  marginTop: -RAISE, width: SHUTTER, height: SHUTTER, borderRadius: SHUTTER / 2,
                  backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center',
                  borderWidth: 4, borderColor: colors.surface,
                  elevation: 8, shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 10, shadowOffset: { width: 0, height: 4 },
                }}
              >
                <ScanLine size={28} color={colors.onAccent} strokeWidth={2.4} />
              </PressableScale>
            </View>
          )
        }
        const tab = SIDE_TABS[route.name]
        const color = focused ? colors.accent : colors.muted
        const Icon = tab.icon
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityLabel={tab.label}
            accessibilityState={{ selected: focused }}
            onPress={() => go(route.key, focused)}
            style={{ flex: 1, height: 64, alignItems: 'center', justifyContent: 'center', gap: space.xs }}
          >
            <Icon size={24} color={color} strokeWidth={2.2} />
            <Text maxFontSizeMultiplier={1.2} style={[type.caption, { color }]}>{tab.label}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}
