/** Two stable hues from an address (FNV-1a hash). */
export function avatarHues(address: string): [number, number] {
  let hash = 0x811c9dc5
  for (let i = 0; i < address.length; i++) {
    hash ^= address.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  const first = hash % 360
  const second = (first + 40 + ((hash >>> 9) % 140)) % 360
  return [first, second]
}
