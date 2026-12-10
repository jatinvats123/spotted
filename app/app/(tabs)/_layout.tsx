import { Tabs } from 'expo-router'
import { Text } from 'react-native'
import { useSpottedTheme } from '@/constants/spotted-theme'

export default function TabsLayout() {
  const colors = useSpottedTheme()
  return (
    <Tabs screenOptions={{
      headerShown: false, tabBarStyle: { backgroundColor: colors.card, borderTopColor: colors.edge, minHeight: 52 },
      tabBarActiveTintColor: colors.accent, tabBarInactiveTintColor: colors.muted,
    }}>
      <Tabs.Screen name="spot" options={{ title: 'Spot', tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 20 }}>◎</Text> }} />
      <Tabs.Screen name="collection" options={{ title: 'Collection', tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 20 }}>▤</Text> }} />
      <Tabs.Screen name="wallet" options={{ title: 'Wallet', tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 20 }}>◇</Text> }} />
    </Tabs>
  )
}
