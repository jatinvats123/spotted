import * as Haptics from 'expo-haptics'
import { Tabs } from 'expo-router'
import { LayoutGrid, ScanLine, UserRound } from 'lucide-react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTheme } from '@/constants/spotted-theme'

export default function TabsLayout() {
  const { colors, type } = useTheme()
  const insets = useSafeAreaInsets()
  const select = { tabPress: () => { void Haptics.selectionAsync().catch(() => undefined) } }
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.background },
        tabBarStyle: {
          height: 64 + insets.bottom,
          paddingTop: 8,
          paddingBottom: insets.bottom + 8,
          backgroundColor: colors.surface,
          borderTopColor: colors.hairline,
          borderTopWidth: 1,
          elevation: 0,
        },
        tabBarLabelStyle: { ...type.caption, marginTop: 2 },
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.muted,
      }}
    >
      <Tabs.Screen name="spot" listeners={select} options={{ title: 'Spot', tabBarIcon: ({ color }) => <ScanLine size={24} color={color} strokeWidth={2.2} /> }} />
      <Tabs.Screen name="collection" listeners={select} options={{ title: 'Collection', tabBarIcon: ({ color }) => <LayoutGrid size={24} color={color} strokeWidth={2.2} /> }} />
      <Tabs.Screen name="wallet" listeners={select} options={{ title: 'Wallet', tabBarIcon: ({ color }) => <UserRound size={24} color={color} strokeWidth={2.2} /> }} />
    </Tabs>
  )
}
