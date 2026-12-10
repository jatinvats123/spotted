import { useColorScheme } from 'react-native'

const dark = {
  background: '#101619', card: '#192529', edge: '#2F4144', text: '#F4F8F6',
  muted: '#AEBFBC', accent: '#80E8BF', accentText: '#0D2A20', loss: '#FF9D9D',
}
const light = {
  background: '#EFF5F2', card: '#FFFFFF', edge: '#CEDBD5', text: '#15251F',
  muted: '#50625A', accent: '#086547', accentText: '#FFFFFF', loss: '#AA303C',
}

export const space = { small: 8, medium: 16, large: 24 }
export const radius = { small: 10, panel: 18 }
export const type = { heading: 34, title: 18, body: 15, caption: 13 }

export function useSpottedTheme() {
  return useColorScheme() === 'light' ? light : dark
}
