export const quickActionItems = [
  { id: 'spot', title: 'Spot something', icon: 'capturePhoto' },
  { id: 'portfolio', title: 'Portfolio', icon: 'task' },
]

export function quickActionRoute(id: string) {
  switch (id) {
    case 'spot': return '/spot'
    case 'portfolio': return '/portfolio'
    default: return null
  }
}
