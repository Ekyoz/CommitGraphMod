// The drawings: the graph itself, as tiles of one continuous vector picture, and the small icons.
import type { GraphSettings } from '../types'
import { type Layout } from './layout'

export const SUBROW = 22
const PAD = 8
/**
 * Rows that come and go together as the pane scrolls, with a picture of the graph for each lot, or a
 * few of them one under the other where an open row makes it too tall for one.
 */
export const LOT = 20

/** Mid tones: each reads at 3:1 or better on the app's light and dark panels. */
const PALETTES = {
  vivid: ['#3b86e8', '#c8761d', '#9a6be0', '#2b9d63', '#d9527f', '#1c98a8', '#a78a1b', '#dd5f45', '#6f7fe0', '#6d9a2c'],
  soft: ['#7194c1', '#b58b5e', '#9278ba', '#59a17c', '#ba788e', '#509ea8', '#a5934d', '#bc8276', '#7881ba', '#819c58'],
}
const HEAD_COLOR = '#3b86e8'
export const TAG_COLOR = '#a78a1b'

/** The color of a line by its number; 0 is HEAD's. */
export function colorOf(colors: GraphSettings['colors'], n: number): string {
  if (colors === 'mono') return n === 0 ? HEAD_COLOR : '#85858c'
  const palette = PALETTES[colors]
  return palette[n % palette.length] ?? HEAD_COLOR
}

export type Geometry = {
  /** Pixels between two lanes. */
  step: number
  /** Top of each row; one more entry than rows, the last the total height. */
  tops: number[]
  /** Height of a row, without what is open under it. */
  row: number
  lines: GraphSettings['lines']
  colors: GraphSettings['colors']
}

export const laneX = (lane: number, step: number): number => PAD + lane * step
export const lanesWidth = (lanes: number, step: number): number => Math.ceil(PAD * 2 + Math.max(0, lanes - 1) * step)

/** `extra[row]` is the height of what is open under a row. */
export function topsOf(rows: number, height: number, extra: Record<number, number>): number[] {
  const tops = [0]
  for (let row = 0; row < rows; row++) tops.push((tops[row] ?? 0) + height + (extra[row] ?? 0))
  return tops
}

export type Node = { kind: 'commit' | 'merge' | 'head' | 'worktree'; isFresh: boolean }

const n1 = (n: number) => String(Math.round(n * 10) / 10)

type Piece = { from: number; to: number; d: string; color: number; isDashed: boolean }

function piecesOf(layout: Layout, g: Geometry): Piece[] {
  const ROW = g.row
  const mid = (row: number) => (g.tops[row] ?? 0) + ROW / 2
  const bottom = g.tops[g.tops.length - 1] ?? 0
  const pieces: Piece[] = []
  for (const { from, to, via, color, isDashed } of layout.links) {
    const put = (y1: number, y2: number, d: string) => pieces.push({ from: y1, to: y2, d, color, isDashed })
    const x1 = laneX(from.lane, g.step)
    const xv = laneX(via, g.step)
    const x2 = to ? laneX(to.lane, g.step) : xv
    let y = mid(from.row)
    const end = to ? mid(to.row) : bottom
    const curve = (xa: number, ya: number, xb: number, yb: number) => {
      if (g.lines === 'angular') return put(ya, yb, `M${n1(xa)} ${n1(ya)}L${n1(xb)} ${n1(yb)}`)
      const bend = (yb - ya) * 0.5
      put(ya, yb, `M${n1(xa)} ${n1(ya)}C${n1(xa)} ${n1(ya + bend)} ${n1(xb)} ${n1(yb - bend)} ${n1(xb)} ${n1(yb)}`)
    }
    // Next row, another lane: one curve does it.
    if (to && to.row === from.row + 1 && end - y <= ROW && x1 !== x2) {
      curve(x1, y, x2, end)
      continue
    }
    if (x1 !== xv) {
      const turn = Math.min(end, y + ROW)
      curve(x1, y, xv, turn)
      y = turn
    }
    const stop = xv === x2 ? end : end - ROW
    if (stop > y) put(y, stop, `M${n1(xv)} ${n1(y)}V${n1(stop)}`)
    if (xv !== x2) curve(xv, Math.max(y, stop), x2, end)
  }
  return pieces
}

/** The lots between two heights, and the one of a row to keep wherever it is. */
export function lotsNear(tops: readonly number[], near: { from: number; to: number }, kept: number): number[] {
  const rows = tops.length - 1
  const lots: number[] = []
  for (let lot = 0; lot * LOT < rows; lot++) {
    const top = tops[lot * LOT] ?? 0
    const bottom = tops[Math.min(rows, (lot + 1) * LOT)] ?? 0
    if ((bottom >= near.from && top <= near.to) || (kept >= 0 && Math.floor(kept / LOT) === lot)) lots.push(lot)
  }
  return lots
}

/** The app takes no picture taller than 4096 px. */
const TALLEST = 4_000

export type Tile = { lot: number; source: string; width: number; top: number; height: number }

/** The graph as pictures, lot by lot: whatever row is open, the lines run on through all of them. */
export function graphTiles(layout: Layout, g: Geometry, nodes: readonly Node[], lots: readonly number[]): Tile[] {
  const ROW = g.row
  const pieces = piecesOf(layout, g)
  const tiles: Tile[] = []
  for (const lot of lots) {
    const end = g.tops[Math.min(g.tops.length - 1, (lot + 1) * LOT)] ?? 0
    const width = lanesWidth(Math.max(1, ...layout.widths.slice(lot * LOT, (lot + 1) * LOT)), g.step)
    for (let top = g.tops[lot * LOT] ?? 0; top < end; top += TALLEST) {
      const h = Math.min(TALLEST, end - top)
      const isIn = (y1: number, y2: number) => y2 >= top - ROW && y1 <= top + h + ROW
      const lines = new Map<string, { color: string; isHead: boolean; isDashed: boolean; d: string }>()
      for (const p of pieces) {
        if (!isIn(p.from, p.to)) continue
        const color = colorOf(g.colors, p.color)
        const key = `${color}${p.color === 0}${p.isDashed}`
        const line = lines.get(key) ?? { color, isHead: p.color === 0, isDashed: p.isDashed, d: '' }
        line.d += p.d
        lines.set(key, line)
      }
      const holes: string[] = []
      const dots: string[] = []
      nodes.forEach((node, row) => {
        const y = (g.tops[row] ?? 0) + ROW / 2
        if (!isIn(y, y)) return
        const at = `cx="${n1(laneX(layout.lanes[row] ?? 0, g.step))}" cy="${n1(y)}"`
        const color = colorOf(g.colors, layout.colors[row] ?? 0)
        const r = node.kind === 'merge' ? 3 : 4
        // A dot sits on its line; a ring is hollow, so the line stops at it.
        if (node.kind !== 'commit') holes.push(`<circle ${at} r="${node.kind === 'head' ? 6.5 : r}"/>`)
        if (node.isFresh) dots.push(`<circle class="n" ${at} r="5" stroke="${color}"/>`)
        if (node.kind === 'worktree') dots.push(`<circle ${at} r="4" fill="none" stroke="currentColor" stroke-opacity=".6" stroke-width="1.5" stroke-dasharray="2 1.6"/>`)
        else if (node.kind === 'merge') dots.push(`<circle ${at} r="3" fill="none" stroke="${color}" stroke-width="2"/>`)
        else dots.push(`<circle ${at} r="4" fill="${color}"/>`)
        if (node.kind === 'head') dots.push(`<circle ${at} r="6.5" fill="none" stroke="${color}" stroke-width="1.5"/>`)
      })
      const paths = [...lines.values()]
        // HEAD's own line is drawn last, over what crosses it.
        .sort((a, b) => Number(a.isHead) - Number(b.isHead))
        .map(l => `<path d="${l.d}" stroke="${l.isDashed ? 'currentColor' : l.color}"${l.isDashed ? ' stroke-dasharray="2.5 3" stroke-opacity=".6"' : ''}/>`)
        .join('')
      const hasFresh = dots.some(d => d.includes('class="n"'))
      const style = hasFresh
        ? '<style>.n{fill:none;stroke-width:2;opacity:0;transform-box:fill-box;transform-origin:center}@media (prefers-reduced-motion:no-preference){.n{animation:n 1.4s ease-out 4}}@keyframes n{0%{opacity:.9;transform:scale(.8)}100%{opacity:0;transform:scale(2.6)}}</style>'
        : ''
      tiles.push({
        lot,
        width,
        top,
        height: h,
        source:
          `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${h}" viewBox="0 ${top} ${width} ${h}">${style}` +
          `<mask id="m" maskUnits="userSpaceOnUse" x="0" y="${top}" width="${width}" height="${h}"><path fill="#fff" d="M0 ${top}h${width}v${h}h-${width}z"/>${holes.join('')}</mask>` +
          `<g fill="none" stroke-width="2" stroke-linecap="butt" mask="url(#m)">${paths}</g>${dots.join('')}</svg>`,
      })
    }
  }
  return tiles
}

/** An empty picture: it holds a size in pixels, which a Box counts in letters and lines. */
export const BLANK = '<svg xmlns="http://www.w3.org/2000/svg"/>'

/** A rounded plate that takes the size it is drawn at, so real text can sit on it. */
export const plate = (color: string, isStrong: boolean): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%"><rect width="100%" height="100%" rx="5" fill="${color}" fill-opacity="${isStrong ? '.36' : '.16'}"/></svg>`

/** The plate of a changed file, as code hosts draw it: what is on it says how. */
const FILE = 'M4.4 2.4h7.2a2 2 0 0 1 2 2v7.2a2 2 0 0 1-2 2H4.4a2 2 0 0 1-2-2V4.4a2 2 0 0 1 2-2'

const ICONS = {
  branch: 'M5 4.6v6.8M5 4.6a1.6 1.6 0 1 0 0-3.2 1.6 1.6 0 0 0 0 3.2M5 14.6a1.6 1.6 0 1 0 0-3.2 1.6 1.6 0 0 0 0 3.2M11.5 6.6a1.6 1.6 0 1 0 0-3.2 1.6 1.6 0 0 0 0 3.2M11.5 6.6c0 2.6-6.5 1.6-6.5 4.8',
  cloud: 'M4.6 12.5a3.1 3.1 0 0 1-.3-6.2 4 4 0 0 1 7.6 1 2.6 2.6 0 0 1-.4 5.2z',
  tag: 'M2 2.8v4.6l6.3 6.3a1.2 1.2 0 0 0 1.7 0l3.7-3.7a1.2 1.2 0 0 0 0-1.7L7.4 2H2.8a.8.8 0 0 0-.8.8M5 5h.01',
  sliders: 'M2 5h6M11.6 5H14M2 11h2.4M8 11h6M9.8 3.2a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6M6.2 9.2a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6',
  chevron: 'M4.5 6.5 8 10l3.5-3.5',
  chevronUp: 'M4.5 9.5 8 6l3.5 3.5',
  chevronRight: 'M6.5 4.5 10 8l-3.5 3.5',
  check: 'M3.5 8.5 6.6 11.5 12.5 5',
  refresh: 'M13 8a5 5 0 1 1-1.5-3.6M13.2 2.2v2.9h-2.9',
  close: 'M4 4l8 8M12 4l-8 8',
  copy: 'M6.8 5.6h5.6a1 1 0 0 1 1 1v5.8a1 1 0 0 1-1 1H6.8a1 1 0 0 1-1-1V6.6a1 1 0 0 1 1-1M3.6 10.4a1 1 0 0 1-1-1V3.6a1 1 0 0 1 1-1h5.8a1 1 0 0 1 1 1',
  prompt: 'M3.6 2.6h8.8a1.2 1.2 0 0 1 1.2 1.2v6a1.2 1.2 0 0 1-1.2 1.2H7.6l-3 2.6V11h-1a1.2 1.2 0 0 1-1.2-1.2v-6a1.2 1.2 0 0 1 1.2-1.2M8 4.9v3.8M6.1 6.8h3.8',
  web: 'M9.4 2.8h3.8v3.8M13 3 7.4 8.6M11.6 9.4v2.8a1 1 0 0 1-1 1H3.8a1 1 0 0 1-1-1V5.4a1 1 0 0 1 1-1h2.8',
  more: 'M3.4 7.7a.3.3 0 1 0 0 .6.3.3 0 0 0 0-.6M8 7.7a.3.3 0 1 0 0 .6.3.3 0 0 0 0-.6M12.6 7.7a.3.3 0 1 0 0 .6.3.3 0 0 0 0-.6',
  all: 'M4 2v12M4 5.5c0 3 7.5 1.5 7.5 5V14M8 2v3.5',
  cloudOff: 'M2.4 2.4l11.2 11.2M6 4.1a4 4 0 0 1 5.9 3.2 2.6 2.6 0 0 1 1.9 3.6M4.6 5.9a3.1 3.1 0 0 0 0 6.6h6.6',
  switch: 'M2.6 5.4h9.8M9.8 2.8l2.6 2.6L9.8 8M13.4 10.8H3.6M6.2 8.2l-2.6 2.6 2.6 2.6',
  track: 'M8 2.6v7M5.2 7 8 9.8 10.8 7M3 13.2h10',
  plus: 'M8 3v10M3 8h10',
  pencil: 'M10.6 3.2l2.2 2.2-7.4 7.4-2.8.6.6-2.8zM9.2 4.6l2.2 2.2',
  undo: 'M5.8 3 2.6 6.2l3.2 3.2M2.8 6.2h6.6a3.6 3.6 0 0 1 0 7.2H6.2',
  trash: 'M3 4.4h10M6.2 4.2V2.8h3.6v1.4M4.4 4.6l.6 8.2h6l.6-8.2M6.8 7v3.4M9.2 7v3.4',
  added: `${FILE}M8 5.4v5.2M5.4 8h5.2`,
  removed: `${FILE}M5.4 8h5.2`,
  changed: `${FILE}M8 7.4a.6.6 0 1 0 0 1.2.6.6 0 0 0 0-1.2`,
  moved: `${FILE}M5.2 8h5.4M8.6 6l2 2-2 2`,
  conflict: `${FILE}M8 5v3.6M8 10.9h.01`,
} as const
export type IconName = keyof typeof ICONS

const TURN =
  '<style>@media (prefers-reduced-motion:no-preference){path{transform-origin:8px 8px;animation:t 1s linear infinite}}@keyframes t{to{transform:rotate(360deg)}}</style>'

export const icon = (name: IconName, color = 'currentColor', isTurning = false): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${isTurning ? TURN : ''}<path d="${ICONS[name]}" fill="none" stroke="${color}" stroke-width="1.5" stroke-linecap="round"/></svg>`

const escapeXml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

export function initialsOf(name: string): string {
  const words = name.replace(/\[bot\]$/i, '').split(/[\s._-]+/).filter(w => /[\p{L}\p{N}]/u.test(w))
  const [first = '?', last = ''] = [words[0], words.length > 1 ? words[words.length - 1] : '']
  return (([...first][0] ?? '?') + ([...last][0] ?? '')).toUpperCase()
}

/** Always the same color for the same person. */
export function avatar(name: string, key: string): string {
  let hash = 7
  for (const char of key || name) hash = (hash * 31 + (char.codePointAt(0) ?? 0)) >>> 0
  const text = initialsOf(name)
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18"><circle cx="9" cy="9" r="9" fill="hsl(${hash % 360} 42% 42%)"/><text x="9" y="11.8" text-anchor="middle" font-family="system-ui" font-size="8" font-weight="600" fill="#fff">${escapeXml(text)}</text></svg>`
}

/** A switch, drawn as the app draws one: on in the accent, off in the ink. */
export const toggle = (isOn: boolean): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 18"><rect width="30" height="18" rx="9" fill="${isOn ? HEAD_COLOR : 'currentColor'}"${isOn ? '' : ' fill-opacity=".28"'}/><circle cx="${isOn ? 21 : 9}" cy="9" r="6.5" fill="#fff"/></svg>`
