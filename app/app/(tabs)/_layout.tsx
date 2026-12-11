import { Tabs } from 'expo-router'
import { SpottedTabBar } from '@/components/navigation/spotted-tab-bar'
import { useTheme } from '@/constants/spotted-theme'

export const unstable_settings = { anchor: 'spot' }

export default function TabsLayout() {
  const { colors } = useTheme()
  return (
    <Tabs
      backBehavior="initialRoute"
      tabBar={(props) => <SpottedTabBar {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.background } }}
    >
      <Tabs.Screen name="discover" options={{ title: 'Discover' }} />
      <Tabs.Screen name="spot" options={{ title: 'Spot' }} />
      <Tabs.Screen name="portfolio" options={{ title: 'Portfolio' }} />
    </Tabs>
  )
}
