export function countedPrice(value: number | null, firstPrice: number | null, fraction: number) {
  if (value === null || value !== firstPrice || fraction >= 1) return value
  return value * Math.max(0, fraction)
}
