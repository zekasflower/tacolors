export const LAST = 0xffffff
export const SPEEDS = [1, 2, 5, 10, 20, 30]
export const DEFAULT_SPEED = 10 // colors per second
/**
 * Typed speeds take up to five digits. Past roughly 200,000 a second the whole
 * screen flashes more than three times a second, which can trigger seizures.
 */
export const SPEED_DIGITS = 5

export const toHex = (n: number) => '#' + n.toString(16).toUpperCase().padStart(6, '0')
export const toRgb = (n: number) => `rgb(${n >> 16},${(n >> 8) & 255},${n & 255})`

const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4))

// Cream text is kept on mid-bright colors such as red #F0433A (0.228);
// ink takes over from about orange #FF6B35 (0.32) upward.
const INK_FROM = 0.25

/** True when the color is bright enough to take ink text; cream otherwise. */
export function isLight(n: number) {
  const r = lin((n >> 16) / 255)
  const g = lin(((n >> 8) & 255) / 255)
  const b = lin((n & 255) / 255)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > INK_FROM
}

/** Reads "1D3557" or "1d3" (shorthand). Returns null until it is a whole color. */
export function parseHex(text: string): number | null {
  if (!/^[0-9a-fA-F]+$/.test(text)) return null
  if (text.length === 3) return parseInt(text.replace(/./g, '$&$&'), 16)
  if (text.length === 6) return parseInt(text, 16)
  return null
}
