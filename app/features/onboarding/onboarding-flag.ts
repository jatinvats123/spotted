import AsyncStorage from '@react-native-async-storage/async-storage'

export const ONBOARDED_KEY = 'spotted:onboarded:v1'

export async function isOnboarded(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(ONBOARDED_KEY)) !== null
  } catch {
    // If storage fails, don't trap the user in onboarding.
    return true
  }
}

export async function markOnboarded() {
  await AsyncStorage.setItem(ONBOARDED_KEY, String(Date.now())).catch(() => undefined)
}
