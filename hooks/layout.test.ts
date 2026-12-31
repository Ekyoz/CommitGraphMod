import { expect, test } from 'claude-code/testing'

import { layoutOf, SETTLED, WORKTREE } from './layout'
import { graphTiles, LOT, lotsNear, topsOf } from './svg'

const c = (hash: string, ...parents: string[]) => ({ hash, parents })

test('a straight history is one lane, one color', () => {
  const l = layoutOf([c('c', 'b'), c('b', 'a'), c('a')], 'c')
  expect(l.lanes).toEqual([0, 0, 0])
  expect(new Set(l.colors).size).toBe(1)
})

test('a merged branch leaves its lane and comes back to it', () => {
  //  m ── main, merge of f
  const l = layoutOf([c('m', 'b', 'f'), c('f', 'a'), c('b', 'a'), c('a')], 'm')
  expect(l.lanes).toEqual([0, 1, 0, 0])
  expect(l.colors[1]).not.toBe(l.colors[0])
  // Every link ends where its parent is drawn.
  for (const link of l.links) expect(link.to?.lane).toBe(l.lanes[link.to?.row ?? -1])
})

test('the current branch keeps the first lane, even when another one is newer', () => {
  const l = layoutOf([c('x', 'a'), c('h', 'a'), c('a')], 'h')
  expect(l.lanes).toEqual([1, 0, 0])
  expect(l.colors[1]).toBe(0)
})

test('uncommitted changes hang on the current commit by a dashed line', () => {
  const l = layoutOf([c(WORKTREE, 'h'), c('x', 'a'), c('h', 'a'), c('a')], 'h')
  const link = l.links[0]
  expect(link?.isDashed).toBe(true)
  expect(link?.to).toEqual({ row: 2, lane: 0 })
})

test('a parent older than the page runs off its bottom', () => {
  expect(layoutOf([c('b', 'gone')], 'b').links[0]?.to).toBe(null)
})

/** A made-up history of 400 commits, the same at each run. */
function madeUp() {
  let seed = 7
  const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n
  return Array.from({ length: 400 }, (_, k) => {
    const parent = () => String(k + 1 + random(9))
    const parents = k > 398 ? [] : [...new Set([parent(), ...(random(4) === 0 ? [parent()] : [])])]
    return c(String(k), ...parents)
  })
}

test('two commits never share a point, whatever the history', () => {
  const commits = madeUp()
  const l = layoutOf(commits, '5')
  // No line runs down through a commit it does not belong to.
  for (const { from, to, via } of l.links) {
    for (let row = from.row + 1; row < (to?.row ?? 400); row++) expect(l.lanes[row] === via).toBe(false)
  }
})

// They load while the person scrolls: a row that moved sideways or changed color would jump under their eyes.
test('older commits move nothing of what is above them', () => {
  const commits = madeUp()
  for (const [head, isHeadSure] of [['5', true], ['5', false], ['350', true], ['350', false], ['elsewhere', false]] as const) {
    const whole = layoutOf(commits, head, isHeadSure)
    for (const count of [SETTLED, 200, 300, 349]) {
      const part = layoutOf(commits.slice(0, count), head, isHeadSure)
      for (const of of ['lanes', 'colors', 'widths', 'gaps'] as const) expect(part[of]).toEqual(whole[of].slice(0, count))
      const g = { step: 14, row: 26, lines: 'curved', colors: 'vivid' } as const
      const drawn = (l: typeof part, rows: number) =>
        graphTiles(l, { ...g, tops: topsOf(rows, 26, {}) }, commits.slice(0, rows).map(() => ({ kind: 'commit', isFresh: false })), [0, 1, 2]).map(t => t.source)
      expect(drawn(part, count)).toEqual(drawn(whole, 400))
    }
  }
})

test('pictures stay under what the app takes, and fill the height of the rows', () => {
  const commits = Array.from({ length: 300 }, (_, k) => c(String(k), String(k + 1)))
  const tops = topsOf(300, 26, { 4: 900 })
  const tiles = graphTiles(layoutOf(commits, '0'), { step: 14, tops, row: 26, lines: 'curved', colors: 'vivid' }, commits.map(() => ({ kind: 'commit', isFresh: false }) as const), lotsNear(tops, { from: 0, to: Infinity }, -1))
  for (const tile of tiles) expect(tile.height <= 4096 && tile.source.length < 131_072).toBe(true)
  expect(tiles.reduce((n, t) => n + t.height, 0)).toBe(300 * 26 + 900)
  tiles.forEach((tile, k) => expect(tile.top).toBe(tops[k * LOT] ?? -1))

  // An open row can be taller than one picture: more of them follow, with no gap.
  const tall = topsOf(30, 26, { 4: 10_000 })
  const slices = graphTiles(layoutOf(commits.slice(0, 30), '0'), { step: 14, tops: tall, row: 26, lines: 'curved', colors: 'vivid' }, commits.slice(0, 30).map(() => ({ kind: 'commit', isFresh: false }) as const), [0, 1])
  expect(slices.map(s => s.lot)).toEqual([0, 0, 0, 1])
  let y = 0
  for (const s of slices) {
    expect(s.top).toBe(y)
    expect(s.height <= 4096).toBe(true)
    y += s.height
  }
  expect(y).toBe(30 * 26 + 10_000)
})

test('what is near the screen, and the row to keep', () => {
  const tops = topsOf(105, 10, {})
  expect(lotsNear(tops, { from: 450, to: 610 }, -1)).toEqual([2, 3])
  expect(lotsNear(tops, { from: -300, to: 100 }, 104)).toEqual([0, 5])
  expect(lotsNear(tops, { from: 0, to: 100 }, 3)).toEqual([0])
  expect(lotsNear(topsOf(0, 10, {}), { from: 0, to: 100 }, -1)).toEqual([])
})
