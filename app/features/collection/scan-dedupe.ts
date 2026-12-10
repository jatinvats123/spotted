import type { NewSpot, SpotRecord } from './types'

export const SCAN_DEDUPE_MS = 10 * 60_000

/** False when the newest collection item is a spot of the same stock from the last 10 minutes. */
export function shouldAddScan(items: readonly SpotRecord[], rwaId: string, now: number): boolean {
  const newest = items[0]
  if (!newest) return true
  return !(newest.rwaId === rwaId && now - newest.ts < SCAN_DEDUPE_MS)
}

/** Adds a scan unless it repeats the newest item from the last 10 minutes. */
export function addScanIfNew(
  collection: { items: readonly SpotRecord[]; add: (spot: NewSpot) => SpotRecord },
  spot: NewSpot & { rwaId: string },
): void {
  if (shouldAddScan(collection.items, spot.rwaId, Date.now())) collection.add(spot)
}
