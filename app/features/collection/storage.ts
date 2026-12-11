import AsyncStorage from '@react-native-async-storage/async-storage'
import type { SpotRecord } from './types'

/** Plain storage functions, usable from React and from the background alert task. */

export const COLLECTION_KEY = 'spotted:collection:v1'
export const MAX_SPOTS = 200

const mintPattern = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/

export function isSpotRecord(value: unknown): value is SpotRecord {
  if (!value || typeof value !== 'object') return false
  const spot = value as Partial<SpotRecord>
  return typeof spot.id === 'string' && typeof spot.symbol === 'string' && typeof spot.name === 'string' &&
    (typeof spot.mint === 'string' && mintPattern.test(spot.mint) ||
      spot.mint === null && spot.kind === 'scan' && typeof spot.rwaId === 'string') && typeof spot.ts === 'number' &&
    (spot.kind === 'scan' || spot.kind === 'paper' || spot.kind === 'buy') &&
    (spot.priceUsd === null || typeof spot.priceUsd === 'number')
}

export function parseSpots(raw: string | null): SpotRecord[] {
  if (!raw) return []
  try {
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter(isSpotRecord).slice(0, MAX_SPOTS) : []
  } catch {
    return []
  }
}

export async function loadSpots(): Promise<SpotRecord[]> {
  return parseSpots(await AsyncStorage.getItem(COLLECTION_KEY))
}

export async function saveSpots(spots: SpotRecord[]): Promise<void> {
  await AsyncStorage.setItem(COLLECTION_KEY, JSON.stringify(spots.slice(0, MAX_SPOTS)))
}

export function makeSpotId(ts: number): string {
  return `${ts.toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}
