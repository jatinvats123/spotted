/** Keeps digits and one decimal point, with at most `decimals` fraction digits. */
export function sanitizeAmount(input: string, decimals = 2): string {
  const cleaned = input.replace(',', '.').replace(/[^0-9.]/g, '')
  const [whole, ...rest] = cleaned.split('.')
  const fraction = rest.join('').slice(0, decimals)
  const trimmedWhole = whole.replace(/^0+(?=\d)/, '').slice(0, 9)
  return rest.length ? `${trimmedWhole || '0'}.${fraction}` : trimmedWhole
}
