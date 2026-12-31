// The graph's drawing. Rows are native buttons laid over one continuous vector graph.
import type { Elements, RenderElement } from 'claude-code'

import type { Commit, Detail, DiffView, FileChange, Found, Ref, Snapshot } from '../types'
import { MOST } from './git'
import { type Layout, layoutOf, SETTLED, WORKTREE } from './layout'
import { chip, held, hit, type Kit, spacer, type Tool, tools } from './parts'
import { branchList, header, type HeaderActs, type HeaderModel } from './screens'
import { ROW_PX } from './settings'
import type { Strings } from './strings'
import { avatar, colorOf, type Geometry, graphTiles, lanesWidth, LOT, lotsNear, type Node, SUBROW, TAG_COLOR, topsOf } from './svg'
import { age, cut, fullDate, stamp, wrapLines } from './words'

export type Model = Omit<HeaderModel, 'found'> & {
  selected: string | null
  detail: Detail | null
  found: Found | null
  now: number
  /** The heights to draw between, in pixels of the whole pane: what is far from the screen is left out. */
  near: { from: number; to: number }
  /** 0 draws everything; each step up leaves more out, to stay under what the app takes. */
  thrift: number
}

export type Surface = Parameters<Parameters<Elements['desktop']['Button']>[0]['onPress']>[0]['surface']

export type Acts = HeaderActs & {
  select: (hash: string) => Promise<unknown>
  openDiff: (commit: Commit | null, file: FileChange) => Promise<unknown>
  copy: (commit: Commit, surface: Surface) => Promise<unknown>
  mention: (commit: Commit) => Promise<unknown>
  openWeb: (url: string, surface: Surface) => Promise<unknown>
}

/** Files listed under an open row, by thrift. */
const FILES_MAX = [40, 24, 12]
const BODY_MAX = 14
const ACTIONS = 48
/** What a button of the app takes across, its gap included, in cells. */
const BUTTON_COLUMNS = 5.8
/** About what one column of the pane measures, to share its width between graph and text. */
const COLUMN_PX = 7.8
/** About what the header takes above the rows. */
const HEADER_PX = 76
/** What a letter of a message takes, on the wide side: a line past the edge would be cut. */
const LETTER_PX = 7
const BODY_LINE = 19

const FILE_COLOR: Record<string, string> = { A: 'success', '?': 'success', D: 'error', U: 'error', R: 'suggestion', C: 'suggestion' }

export function draw(kit: Kit, m: Model, acts: Acts): RenderElement {
  const { Box, Text } = kit
  const s = m.snapshot
  // Outside a repo there is nothing to say, and the pane is on its way out.
  if (!s) return <Box>{m.watch.error ? <Text color="error">{m.watch.error}</Text> : m.watch.isLoaded ? null : <Text dimColor>{m.t.loading}</Text>}</Box>
  const body = () => {
    const main = (does: Acts) => (m.found ? foundList(kit, m, s, m.found, does) : graph(kit, m, s, does))
    if (m.screen !== 'branches') return main(acts)
    // Around the branches, a press anywhere on the graph closes them. It goes first when there is too much to draw.
    const closing: Acts = { ...acts, select: () => acts.show('graph'), openDiff: () => acts.show('graph') }
    return branchList(kit, { ...m, found: '' }, m.near, s, acts, m.thrift === 0 ? main(closing) : null)
  }
  return (
    <Box flexDirection="column" gap="sm">
      {header(kit, { ...m, found: m.found?.query ?? '' }, s, acts)}
      {m.watch.error ? <Text color="error">{m.watch.error}</Text> : null}
      {body()}
    </Box>
  )
}

/** The address of a commit's row, for a press or a scroll. */
export const rowKey = (hash: string): string => `row:${hash.slice(0, 12)}`

function badges(kit: Kit, m: Model, refs: Ref[], color: string) {
  const columns = m.thrift < 2 ? m.columns : 0
  const room = columns < 56 ? 16 : columns < 90 ? 24 : 36
  const max = columns < 56 ? 1 : columns < 90 ? 2 : 4
  const { remotes, tags } = m.settings
  const kept = refs.filter(r => (r.kind === 'tag' ? tags : r.kind === 'remote' ? remotes : true))
  const shown = kept.slice(0, max).map(r => {
    const name = cut(r.name, room)
    if (r.kind === 'tag') return chip(kit, r.full, name, TAG_COLOR, { icon: 'tag' })
    if (r.kind === 'remote') return chip(kit, r.full, name, color, { icon: 'cloud' })
    return chip(kit, r.full, r.synced && remotes ? `${name} · ${r.synced}` : name, color, { icon: 'branch', isStrong: r.kind === 'head' })
  })
  const more = kept.length - max
  return more > 0 ? [...shown, chip(kit, 'more', `+${more}`, color)] : shown
}

type RowOptions = { commit: Commit; refs: Ref[]; color: string; width: number; isOpen: boolean; isHead: boolean }

function commitRow(kit: Kit, m: Model, acts: Acts, { commit: c, refs, color, width, isOpen, isHead }: RowOptions) {
  const { Box, Svg, Text } = kit
  const { settings, t } = m
  const height = ROW_PX[settings.rowHeight]
  const isMerge = c.parents.length > 1
  const isIn = (when: 'auto' | 'always' | 'never', columns: number) => when === 'always' || (when === 'auto' && m.columns >= columns && m.thrift < 2)
  const isAbsolute = settings.dates === 'absolute'
  return (
    <Box alignItems="center" gap="xs" paddingRight="xs" minHeight={held(height)} backgroundColor={isOpen ? 'selectionBg' : undefined}>
      {spacer(kit, width, height)}
      {badges(kit, m, refs, color)}
      <Box flexGrow={1} flexShrink={1} overflow="hidden">
        <Text size="footnote" weight={isHead ? 'semibold' : undefined} dimColor={(isMerge && !isHead) || undefined} wrap="truncate-end">
          {c.subject || t.noSubject}
        </Text>
      </Box>
      {isIn(settings.hash, 96) ? (
        <Text size="caption" dimColor mono>
          {c.hash.slice(0, 7)}
        </Text>
      ) : null}
      {settings.avatars && m.columns >= 48 && m.thrift === 0 ? <Svg source={avatar(c.author, c.email)} alt={c.author} width={18} height={18} /> : null}
      {isIn(settings.author, 80) ? (
        <Box width={14} flexShrink={0}>
          <Text size="caption" dimColor wrap="truncate-end">
            {c.author}
          </Text>
        </Box>
      ) : null}
      <Box width={isAbsolute ? 14 : 7} flexShrink={0} justifyContent="flex-end">
        <Text size="caption" dimColor tabular wrap="truncate-end">
          {isAbsolute ? stamp(c.at) : age(c.at, m.now, t)}
        </Text>
      </Box>
      {hit(kit, rowKey(c.hash), t.commitLabel(c.hash.slice(0, 7), cut(c.subject, 40)), height, () => acts.select(c.hash))}
    </Box>
  )
}

type Part = { height: number; node: (width: number) => RenderElement }
type Opened = { height: number; rows: (width: number) => RenderElement[] }

function fileRows(kit: Kit, m: Model, files: FileChange[], commit: Commit | null, acts: Acts): Part[] {
  const { Box, Text } = kit
  const { t } = m
  const most = FILES_MAX[m.thrift] ?? 12
  const rows = files.slice(0, most).map((f): Part => {
    const slash = f.path.replace(/\/$/, '').lastIndexOf('/')
    return {
      height: SUBROW,
      node: width => (
        <Box alignItems="center" gap="xs" paddingRight="xs" minHeight={held(SUBROW)}>
          {spacer(kit, width, SUBROW)}
          <Box width={1.4} flexShrink={0} justifyContent="center">
            <Text size="caption" weight="semibold" mono color={FILE_COLOR[f.status] ?? 'warning'}>
              {f.status === '?' ? 'N' : f.status}
            </Text>
          </Box>
          <Text size="footnote" strikethrough={f.status === 'D' || undefined} wrap="truncate-end">
            {f.path.slice(slash + 1)}
          </Text>
          <Box flexGrow={1} flexShrink={100} overflow="hidden">
            <Text size="caption" dimColor wrap="truncate-end">
              {f.path.slice(0, Math.max(0, slash))}
            </Text>
          </Box>
          {f.isStaged ? (
            <Text size="caption" color="success">
              {t.staged}
            </Text>
          ) : null}
          {f.added ? (
            <Text size="caption" color="diffAdded" tabular>
              +{f.added}
            </Text>
          ) : null}
          {f.removed ? (
            <Text size="caption" color="diffRemoved" tabular>
              −{f.removed}
            </Text>
          ) : null}
          {hit(kit, `file:${f.path}`, t.fileLabel(f.path, t.fileWords[f.status] ?? t.fileWords.M ?? ''), SUBROW, () => acts.openDiff(commit, f))}
        </Box>
      ),
    }
  })
  if (files.length > most) {
    rows.push({
      height: SUBROW,
      node: width => (
        <Box alignItems="center" gap="xs" minHeight={held(SUBROW)}>
          {spacer(kit, width, SUBROW)}
          <Text size="caption" dimColor wrap="truncate-end">
            {t.moreFiles(files.length - most)}
          </Text>
        </Box>
      ),
    })
  }
  return rows
}

const hostOf = (web: string): string | null => (/github/.test(web) ? 'GitHub' : /gitlab/.test(web) ? 'GitLab' : /bitbucket/.test(web) ? 'Bitbucket' : null)

/** What opens under a row: lines of known heights, so the graph beside them keeps running. */
function opened(kit: Kit, m: Model, commit: Commit | null, web: string | null, lanes: number, acts: Acts): Opened {
  const { Box, Text } = kit
  const { t } = m
  const detail = m.detail?.hash === (commit?.hash ?? WORKTREE) ? m.detail : null
  const files = detail?.files ?? []
  const parts: Part[] = []
  const line = (content: RenderElement | (RenderElement | null)[] | null, height = SUBROW) =>
    parts.push({
      height,
      node: width => (
        <Box alignItems="center" gap="xs" paddingRight="xs" minHeight={held(height)}>
          {spacer(kit, width, height)}
          {content}
        </Box>
      ),
    })

  if (commit) {
    const isSame = !detail?.committer || detail.committer === commit.author || detail.committer === 'GitHub'
    const actions: Tool[] = [
      { key: 'copy', name: 'copy', label: t.copyHash, press: press => acts.copy(commit, press.surface) },
      { key: 'mention', name: 'prompt', label: t.addToPrompt, press: () => acts.mention(commit) },
    ]
    if (web) actions.push({ key: 'web', name: 'web', label: t.openOn(hostOf(web)), press: press => acts.openWeb(`${web}/commit/${commit.hash}`, press.surface) })
    line(
      [
        <Box flexGrow={1} flexShrink={1} overflow="hidden">
          <Text size="caption" dimColor wrap="truncate-end">
            {commit.author}, {fullDate(commit.at, t)}
            {isSame ? '' : t.committedBy(detail?.committer ?? '')}
          </Text>
        </Box>,
        // In the flow, the app would keep room around its buttons, and the graph beside would run short of it.
        <Box flexShrink={0} width={actions.length * BUTTON_COLUMNS} />,
        <Box position="absolute" top={0} bottom={0} right={0.7} alignItems="center">
          {tools(kit, actions, true)}
        </Box>,
      ],
      ACTIONS,
    )
    if (detail?.body) {
      const room = Math.max(24, Math.floor((m.columns * COLUMN_PX - lanes) / LETTER_PX))
      for (const text of wrapLines(detail.body, room, BODY_MAX)) {
        if (text) {
          line(
            <Text size="footnote" wrap="truncate-end">
              {text}
            </Text>,
            BODY_LINE,
          )
        } else line(null, 8)
      }
      line(null, 4)
    }
  }
  const added = files.reduce((n, f) => n + (f.added ?? 0), 0)
  const removed = files.reduce((n, f) => n + (f.removed ?? 0), 0)
  line([
    <Text size="caption" weight="semibold">
      {!detail || detail.isLoading ? t.readingFiles : files.length === 0 ? t.noFiles : t.files(files.length)}
    </Text>,
    added > 0 ? (
      <Text size="caption" color="diffAdded" tabular>
        +{added}
      </Text>
    ) : null,
    removed > 0 ? (
      <Text size="caption" color="diffRemoved" tabular>
        −{removed}
      </Text>
    ) : null,
  ])
  parts.push(...fileRows(kit, m, files, commit, acts))
  line(null, 8)
  return { height: parts.reduce((n, p) => n + p.height, 0), rows: width => parts.map(p => p.node(width)) }
}

function changesWord(changes: FileChange[], t: Strings): string {
  const staged = changes.filter(f => f.isStaged).length
  const conflicts = changes.filter(f => f.status === 'U').length
  return [t.files(changes.length), staged > 0 && t.stagedCount(staged), conflicts > 0 && t.conflicts(conflicts)].filter(Boolean).join(', ')
}

type Stage = { layout: Layout; g: Geometry; nodes: Node[]; alt: string; openRow: number; rowsAt: (row: number) => RenderElement[] }

/**
 * The rows near the screen, by lots, each over its picture of the graph: rows are drawn after it,
 * translucent, so the lines show. What is left out keeps its height.
 */
function stage(kit: Kit, near: Model['near'], { layout, g, nodes, alt, openRow, rowsAt }: Stage) {
  const { Box, Svg } = kit
  const total = g.tops[g.tops.length - 1] ?? 0
  const lots = lotsNear(g.tops, { from: near.from - HEADER_PX, to: near.to - HEADER_PX }, openRow)
  const parts: RenderElement[] = []
  let y = 0
  const gapTo = (end: number) => {
    if (end > y) parts.push(<Box flexShrink={0} minHeight={held(end - y)} />)
  }
  graphTiles(layout, g, nodes, lots).forEach((tile, k) => {
    const first = (lots[k] ?? 0) * LOT
    const rows = Array.from({ length: Math.min(LOT, nodes.length - first) }, (_, n) => first + n)
    gapTo(tile.top)
    parts.push(
      <Box flexDirection="column">
        <Box position="absolute" top={0} left={0}>
          <Svg source={tile.source} alt={k === 0 ? alt : ''} width={tile.width} height={tile.height} />
        </Box>
        {rows.flatMap(rowsAt)}
      </Box>,
    )
    y = tile.top + tile.height
  })
  gapTo(total)
  return (
    <Box key="stage" flexDirection="column" minHeight={held(total)}>
      {parts}
    </Box>
  )
}

const widest = (widths: number[]): number => widths.reduce((most, w) => Math.max(most, w), 1)

type LaidOut = { layout: Layout; first: number; most: number }
let laidOut: { key: string; is: LaidOut } | null = null
/** The lanes of a long history take a while, and each scroll asks for them. */
function layoutFor(lines: Commit[], head: string | null, isHeadSure: boolean): LaidOut {
  const key = `${head} ${isHeadSure} ${lines.map(c => c.hash).join('')}`
  if (laidOut?.key !== key) {
    const layout = layoutOf(lines, head, isHeadSure)
    laidOut = { key, is: { layout, first: widest(layout.widths.slice(0, SETTLED)), most: widest(layout.widths) } }
  }
  return laidOut.is
}

function graph(kit: Kit, m: Model, s: Snapshot, acts: Acts) {
  const { Box, Text } = kit
  const { settings, t } = m
  const hasChanges = settings.worktree && s.changes.length > 0
  const head = s.branch.oid
  const lines: Commit[] = hasChanges
    ? [{ hash: WORKTREE, parents: head ? [head] : [], author: '', email: '', at: 0, subject: '' }, ...s.commits]
    : s.commits
  if (lines.length === 0) return <Text dimColor>{t.noCommits}</Text>

  // A branch may not hold HEAD; all of them, or HEAD's own history, do.
  const { layout, first, most } = layoutFor(lines, head, !(m.watch.filter ?? settings.view).startsWith('refs/'))
  // The first rows set the step, so that it holds as older ones load, unless those need far more lanes.
  const room = m.columns * COLUMN_PX
  const step = Math.min(14, Math.max(6, Math.min((room * 0.36) / first, (room * 0.6) / most)))
  const openRow = m.selected === null ? -1 : lines.findIndex(c => c.hash === m.selected)
  const openLanes = lanesWidth(Math.max(1, layout.gaps[openRow] ?? 1), step)
  const open = openRow < 0 ? null : opened(kit, m, m.selected === WORKTREE ? null : (lines[openRow] ?? null), s.web, openLanes, acts)
  const height = ROW_PX[settings.rowHeight]
  const tops = topsOf(lines.length, height, open ? { [openRow]: open.height } : {})
  const fresh = new Set(s.fresh)
  const nodes = lines.map(
    (c): Node => ({
      kind: c.hash === WORKTREE ? 'worktree' : c.hash === head ? 'head' : c.parents.length > 1 ? 'merge' : 'commit',
      isFresh: fresh.has(c.hash),
    }),
  )

  const rowsAt = (row: number) => {
    const c = lines[row]
    if (!c) return []
    const width = lanesWidth(layout.widths[row] ?? 1, step)
    const isOpen = row === openRow
    const own =
      c.hash === WORKTREE ? (
        <Box alignItems="center" gap="xs" paddingRight="xs" minHeight={held(height)} backgroundColor={isOpen ? 'selectionBg' : undefined}>
          {spacer(kit, width, height)}
          <Text size="footnote" weight="medium" wrap="truncate-end">
            {t.uncommitted}
          </Text>
          <Box flexGrow={1} />
          <Text size="caption" color={s.changes.some(f => f.status === 'U') ? 'error' : 'warning'} tabular>
            {changesWord(s.changes, t)}
          </Text>
          {hit(kit, rowKey(WORKTREE), `${t.uncommitted}, ${changesWord(s.changes, t)}`, height, () => acts.select(WORKTREE))}
        </Box>
      ) : (
        commitRow(kit, m, acts, {
          commit: c,
          refs: s.refs[c.hash] ?? [],
          color: colorOf(settings.colors, layout.colors[row] ?? 0),
          width,
          isOpen,
          isHead: c.hash === head,
        })
      )
    return isOpen && open ? [own, ...open.rows(openLanes)] : [own]
  }
  const g = { step, tops, row: height, lines: settings.lines, colors: settings.colors }

  return (
    <Box flexDirection="column" gap="sm">
      {stage(kit, m.near, { layout, g, nodes, alt: t.graphOf(s.commits.length), openRow, rowsAt })}
      {s.hasOlder ? (
        <Text size="caption" dimColor>
          {s.commits.length < MOST ? t.loadingOlder : t.mostLoaded(MOST)}
        </Text>
      ) : null}
    </Box>
  )
}

/** Results come from anywhere in the history, so they are dots without lines. */
function foundList(kit: Kit, m: Model, s: Snapshot, found: Found, acts: Acts) {
  const { Box, Text } = kit
  const { settings, t } = m
  const list = found.commits
  const openRow = m.selected === null ? -1 : list.findIndex(c => c.hash === m.selected)
  const width = lanesWidth(1, 14)
  const open = openRow < 0 ? null : opened(kit, m, list[openRow] ?? null, s.web, width, acts)
  const height = ROW_PX[settings.rowHeight]
  const tops = topsOf(list.length, height, open ? { [openRow]: open.height } : {})
  const layout: Layout = { lanes: list.map(() => 0), colors: list.map(() => 0), links: [], widths: list.map(() => 1), gaps: list.map(() => 1) }
  const nodes = list.map((c): Node => ({ kind: c.hash === s.branch.oid ? 'head' : c.parents.length > 1 ? 'merge' : 'commit', isFresh: false }))
  const rowsAt = (row: number) => {
    const c = list[row]
    if (!c) return []
    const own = commitRow(kit, m, acts, {
      commit: c,
      refs: s.refs[c.hash] ?? [],
      color: colorOf(settings.colors, 0),
      width,
      isOpen: row === openRow,
      isHead: c.hash === s.branch.oid,
    })
    return row === openRow && open ? [own, ...open.rows(width)] : [own]
  }
  const g = { step: 14, tops, row: height, lines: settings.lines, colors: settings.colors }
  return (
    <Box flexDirection="column" gap="xs">
      <Text size="caption" dimColor>
        {found.isLoading ? t.searching : list.length === 0 ? t.noResults : list.length >= 100 ? t.mostRecent(100) : t.results(list.length)}
      </Text>
      {list.length > 0 ? stage(kit, m.near, { layout, g, nodes, alt: t.results(list.length), openRow, rowsAt }) : null}
    </Box>
  )
}

/** The minimized pane: where the repo stands, at a glance. */
export function glance(kit: Kit, m: Pick<Model, 'snapshot' | 'watch' | 'settings' | 't' | 'now'>): RenderElement {
  const { Box, Text } = kit
  const { snapshot: s, t } = m
  if (!s) return <Box>{m.watch.error ? <Text dimColor>{m.watch.error}</Text> : null}</Box>
  const last = s.commits[0]
  return (
    <Box flexDirection="column" gap="xs">
      <Box alignItems="center" gap="xs">
        {chip(kit, 'on', cut(s.branch.name ?? t.detached((s.branch.oid ?? '').slice(0, 7)), 22), colorOf(m.settings.colors, 0), { icon: 'branch', isStrong: true })}
        {s.branch.ahead > 0 ? <Text size="caption" color="success">↑{s.branch.ahead}</Text> : null}
        {s.branch.behind > 0 ? <Text size="caption" color="warning">↓{s.branch.behind}</Text> : null}
        {s.changes.length > 0 ? <Text size="caption" color="warning">{changesWord(s.changes, t)}</Text> : null}
      </Box>
      {last ? (
        <Text size="caption" dimColor wrap="truncate-end">
          {last.subject}, {age(last.at, m.now, t)}
        </Text>
      ) : null}
    </Box>
  )
}

export function diffPane(kit: Pick<Kit, 'Box' | 'Code' | 'Text'>, view: DiffView | null, t: Strings): RenderElement {
  const { Box, Code, Text } = kit
  if (!view) return <Text dimColor>{t.pickFile}</Text>
  const note = view.note === 'same' && view.from ? t.movedFrom(view.from) : view.note ? t.notes[view.note] : null
  return (
    <Box flexDirection="column" gap="sm">
      <Box flexDirection="column">
        <Text weight="semibold" wrap="truncate-end">
          {view.title}
        </Text>
        <Text size="caption" dimColor wrap="truncate-end">
          {view.path}, {view.commit ? view.commit.slice(0, 7) : t.uncommittedDiff}
        </Text>
      </Box>
      {note ? <Text dimColor>{note}</Text> : null}
      {view.source ? <Code source={view.source} format="diff" path={view.path} /> : null}
    </Box>
  )
}
