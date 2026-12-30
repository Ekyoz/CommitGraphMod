// Where each commit and each parent link goes: lanes, not characters. Pure, so it is tested alone.
import type { Commit } from '../types'

export type Point = { row: number; lane: number }

/** A child to parent link. It leaves the child, runs down `via`, and enters the parent. */
export type Link = {
  from: Point
  /** Null where the parent is older than the page: the link runs off its bottom. */
  to: Point | null
  via: number
  color: number
  isDashed: boolean
}

export type Layout = {
  /** The lane of each row's commit. */
  lanes: number[]
  /** The color of each row's commit. */
  colors: number[]
  links: Link[]
  /** Lanes that row needs, itself and what passes beside it. */
  widths: number[]
  /** Lanes in use between a row and the next: what an open row has to leave room for. */
  gaps: number[]
}

type Lane = { awaits: string; color: number }

/**
 * Older commits load while the person scrolls, and must move nothing of what is above them: whatever
 * depends on the whole list is settled by this many rows, the first ones.
 */
export const SETTLED = 100

/** Row 0's stand-in hash when there are uncommitted changes. */
export const WORKTREE = 'worktree'

/** `isHeadSure`: HEAD is in this history, be it further down than what is loaded. */
export function layoutOf(commits: readonly Pick<Commit, 'hash' | 'parents'>[], head: string | null, isHeadSure = false): Layout {
  const rowOf = new Map(commits.map((c, row) => [c.hash, row]))
  const lanes: (Lane | null)[] = []
  const out: Layout = { lanes: [], colors: [], links: [], widths: [], gaps: [] }
  let nextColor = 1

  // HEAD's line keeps the first lane and the first color, however far down HEAD is.
  if (head !== null && (isHeadSure || (rowOf.get(head) ?? SETTLED) < SETTLED)) lanes[0] = { awaits: head, color: 0 }

  const freeLane = (after = 0) => {
    for (let k = after; k < lanes.length; k++) if (!lanes[k]) return k
    return Math.max(lanes.length, after)
  }

  commits.forEach((c, row) => {
    const waiting = lanes.flatMap((lane, k) => (lane?.awaits === c.hash ? [k] : []))
    const isWorktree = c.hash === WORKTREE
    const lane = isWorktree ? 0 : (waiting[0] ?? freeLane())
    const color = isWorktree ? 0 : (lanes[lane]?.color ?? nextColor++)
    for (const k of waiting) lanes[k] = null
    out.lanes.push(lane)
    out.colors.push(color)

    c.parents.forEach((parent, nth) => {
      const target = rowOf.get(parent)
      // A lane that already runs down to this parent is shared, except by a first parent, which
      // keeps its own line so that a branch reads as one color from its tip to its fork.
      const shared = lanes.findIndex(l => l?.awaits === parent)
      let via: number
      if (nth === 0) via = isWorktree && shared >= 0 ? shared : lane
      else if (shared >= 0) via = shared
      else via = freeLane(lane + 1)
      const known = lanes[via]?.awaits === parent ? lanes[via] : null
      const linkColor = known?.color ?? (nth === 0 ? color : nextColor++)
      if (!known) lanes[via] = { awaits: parent, color: linkColor }
      out.links.push({
        from: { row, lane },
        to: target === undefined ? null : { row: target, lane: -1 },
        via,
        color: linkColor,
        isDashed: isWorktree,
      })
    })
    while (lanes.length > 0 && !lanes[lanes.length - 1]) lanes.pop()
  })

  // Every parent's lane is known now.
  for (const link of out.links) if (link.to) link.to.lane = out.lanes[link.to.row] ?? 0

  const widths = out.lanes.map(lane => lane + 1)
  const gaps = commits.map(() => 0)
  for (const { from, to, via } of out.links) {
    const last = to?.row ?? commits.length
    for (let row = from.row; row < last; row++) gaps[row] = Math.max(gaps[row] ?? 0, via + 1)
    // The curve into the parent crosses the lanes between, in the gap just above it.
    if (to) gaps[to.row - 1] = Math.max(gaps[to.row - 1] ?? 0, to.lane + 1)
    gaps[from.row] = Math.max(gaps[from.row] ?? 0, from.lane + 1)
  }
  out.gaps = gaps
  out.widths = widths.map((w, row) => Math.max(w, gaps[row] ?? 0, gaps[row - 1] ?? 0))
  return out
}
