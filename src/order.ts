/**
 * Three ways to walk through all 16,777,216 colors. All start on black
 * (position 0). count and fade end on white; wander ends on pure red.
 *
 * count: hex order, #000000, #000001, #000002 … The position is the color.
 * fade:  by brightness. Colors are grouped into 766 levels by r + g + b, from
 *        black to white. Inside a level the path snakes through every hue of
 *        that brightness, and each level starts where the last one ended, so
 *        no step ever moves a channel by more than 1.
 * wander: a Hilbert curve through the color cube. Every step moves exactly one
 *        channel by 1, and the path fills a small block of similar colors
 *        before moving to the block next to it.
 */
export type Mode = 'count' | 'fade' | 'wander'

export interface Order {
  colorAt(position: number): number
  positionOf(color: number): number
}

export const count: Order = {
  colorAt: (position) => position,
  positionOf: (color) => color,
}

// ───── fade ─────
const LEVELS = 766
const rMin = (s: number) => Math.max(0, s - 510)
const rMax = (s: number) => Math.min(255, s)
const gMin = (s: number, r: number) => Math.max(0, s - r - 255)
const gMax = (s: number, r: number) => Math.min(255, s - r)

const levelStart = new Int32Array(LEVELS + 1) // position of each level's first color
const rUp = new Uint8Array(LEVELS) // 1: rows run from low red to high red
const gUp = new Uint8Array(LEVELS) // 1: the first row runs from low green to high green

// Pick each level's direction so it begins next to where the previous one ended.
{
  let end = [0, 0] // red and green of the last color placed
  for (let s = 0; s < LEVELS; s++) {
    const rows = rMax(s) - rMin(s) + 1
    let size = 0
    for (let r = rMin(s); r <= rMax(s); r++) size += gMax(s, r) - gMin(s, r) + 1
    levelStart[s + 1] = levelStart[s] + size

    let best = Infinity
    for (const up of [1, 0]) {
      for (const first of [1, 0]) {
        const r0 = up ? rMin(s) : rMax(s)
        const g0 = first ? gMin(s, r0) : gMax(s, r0)
        const far = Math.abs(r0 - end[0]) + Math.abs(g0 - end[1])
        if (far < best) {
          best = far
          rUp[s] = up
          gUp[s] = first
        }
      }
    }
    const rLast = rUp[s] ? rMax(s) : rMin(s)
    const lastRowUp = (rows - 1) % 2 === 0 ? gUp[s] : 1 - gUp[s]
    end = [rLast, lastRowUp ? gMax(s, rLast) : gMin(s, rLast)]
  }
}

// Where each row of one level starts; kept for the level in use.
let cached = -1
const rowStart = new Int32Array(257)
function loadRows(s: number) {
  if (cached === s) return
  cached = s
  const rows = rMax(s) - rMin(s) + 1
  rowStart[0] = 0
  for (let j = 0; j < rows; j++) {
    const r = rUp[s] ? rMin(s) + j : rMax(s) - j
    rowStart[j + 1] = rowStart[j] + gMax(s, r) - gMin(s, r) + 1
  }
}

export const fade: Order = {
  colorAt(position) {
    let lo = 0
    let hi = LEVELS - 1
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1
      if (levelStart[mid] <= position) lo = mid
      else hi = mid - 1
    }
    const s = lo
    loadRows(s)
    const within = position - levelStart[s]
    let a = 0
    let b = rMax(s) - rMin(s)
    while (a < b) {
      const mid = (a + b + 1) >> 1
      if (rowStart[mid] <= within) a = mid
      else b = mid - 1
    }
    const r = rUp[s] ? rMin(s) + a : rMax(s) - a
    const k = within - rowStart[a]
    const up = a % 2 === 0 ? gUp[s] : 1 - gUp[s]
    const g = up ? gMin(s, r) + k : gMax(s, r) - k
    return (r << 16) | (g << 8) | (s - r - g)
  },

  positionOf(color) {
    const r = color >> 16
    const g = (color >> 8) & 255
    const s = r + g + (color & 255)
    loadRows(s)
    const a = rUp[s] ? r - rMin(s) : rMax(s) - r
    const up = a % 2 === 0 ? gUp[s] : 1 - gUp[s]
    return levelStart[s] + rowStart[a] + (up ? g - gMin(s, r) : gMax(s, r) - g)
  },
}

// ───── wander ─────
// Skilling's method: a position's bits, dealt out three ways, turn into the
// three channels and back.
const BITS = 8
const x = new Int32Array(3)

export const wander: Order = {
  colorAt(position) {
    x[0] = x[1] = x[2] = 0
    for (let j = BITS - 1; j >= 0; j--) {
      x[0] |= ((position >> (3 * j + 2)) & 1) << j
      x[1] |= ((position >> (3 * j + 1)) & 1) << j
      x[2] |= ((position >> (3 * j)) & 1) << j
    }
    let t = x[2] >> 1
    x[2] ^= x[1]
    x[1] ^= x[0]
    x[0] ^= t
    for (let q = 2; q !== 1 << BITS; q <<= 1) {
      const p = q - 1
      for (let i = 2; i >= 0; i--) {
        if (x[i] & q) x[0] ^= p
        else {
          t = (x[0] ^ x[i]) & p
          x[0] ^= t
          x[i] ^= t
        }
      }
    }
    return (x[0] << 16) | (x[1] << 8) | x[2]
  },

  positionOf(color) {
    x[0] = color >> 16
    x[1] = (color >> 8) & 255
    x[2] = color & 255
    const top = 1 << (BITS - 1)
    let t = 0
    for (let q = top; q > 1; q >>= 1) {
      const p = q - 1
      for (let i = 0; i < 3; i++) {
        if (x[i] & q) x[0] ^= p
        else {
          t = (x[0] ^ x[i]) & p
          x[0] ^= t
          x[i] ^= t
        }
      }
    }
    x[1] ^= x[0]
    x[2] ^= x[1]
    t = 0
    for (let q = top; q > 1; q >>= 1) if (x[2] & q) t ^= q - 1
    x[0] ^= t
    x[1] ^= t
    x[2] ^= t
    let position = 0
    for (let j = BITS - 1; j >= 0; j--) {
      position = (position << 3) | (((x[0] >> j) & 1) << 2) | (((x[1] >> j) & 1) << 1) | ((x[2] >> j) & 1)
    }
    return position
  },
}

export const orders: Record<Mode, Order> = { count, fade, wander }
