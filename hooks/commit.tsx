// What opens under a row: the commit told in full, then its files. All in lines of known heights, so that the
// graph beside them keeps running, and only those near the screen are drawn, so that there can be many.
import type { RenderElement } from 'claude-code'

import type { Commit, Detail, FileChange, Folds, Ref } from '../types'
import { WORKTREE } from './layout'
import { fit, fitPath, type MessageLine, messageLines, widthOf, wrap } from './message'
import { chip, COLUMN_PX, glyph, held, hit, type Kit, mark, spacer, type Tool, tools } from './parts'
import { avatar, type IconName, SUBROW, TAG_COLOR } from './svg'
import type { Acts, Model } from './view'
import { fullDate, stamp } from './words'

/** What was unfolded under a row just opened: nothing. */
export const FOLDED: Folds = { message: false, files: false, closed: [] }

/** The app's text sizes, in pixels. */
const TITLE = 14
const TEXT = 13
const SMALL = 12

const TITLE_LINE = 20
const TEXT_LINE = 19
const CHIP_LINE = 24
/** Between two things in a line, and at its right end, as the app spaces them. */
const GAP = 8
const EDGE = 6
/** One column of a Box, in pixels. */
const CELL = 8.4
const ICON = 14
const AVATAR = 26
/** What one of the small buttons takes across. */
const BUTTON = 34

/** Past so many lines, only the first ones show until more is asked for: a few hidden ones are not worth a press. */
const MESSAGE = { most: 11, first: 8 }
const FILES = { most: 34, first: 30 }
/**
 * How many lines there can be of each, everything unfolded. The app takes no Box over 10,000 lines of text
 * high, and the rows of a long history fill 8,000: with these, what is open always fits in the rest.
 */
const MESSAGE_MAX = 400
const FILES_MAX = 1_000
/** A subject of more lines is a whole paragraph, as git gives where no blank line follows it. */
const TITLE_MAX = 5
/** A release can put hundreds of tags on one commit. */
const REFS_MAX = 12
/** So many pixels of it are drawn wherever the pane is, for a jump back to it to land on something. */
const TOP = 600

/** A line, built only if it is drawn: there can be thousands, and each scroll asks for a drawing. `top` is where it stands in the pane. */
type Part = { height: number; node: (lanes: number, top: number) => RenderElement }
/** `rows` takes the width of the lanes, the heights to draw between, and where it starts, all in pixels of the pane. */
export type Opened = { height: number; rows: (lanes: number, near: { from: number; to: number }, top: number) => RenderElement[] }

const CHANGES: Record<string, { icon: IconName; color: string }> = {
  A: { icon: 'added', color: '#2b9d63' },
  '?': { icon: 'added', color: '#2b9d63' },
  D: { icon: 'removed', color: '#dd5f45' },
  U: { icon: 'conflict', color: '#dd5f45' },
  R: { icon: 'moved', color: '#3b86e8' },
  C: { icon: 'moved', color: '#3b86e8' },
}
const CHANGED: { icon: IconName; color: string } = { icon: 'changed', color: '#c8761d' }

type Content = RenderElement | (RenderElement | null)[] | null

const lineOf =
  (kit: Kit) =>
  (height: number, content: (top: number) => Content, left = 0): Part => ({
    height,
    node: (lanes, top) => (
      <kit.Box alignItems="center" gap="xs" paddingRight="xs" minHeight={held(height)}>
        {spacer(kit, lanes + left, height)}
        {content(top)}
      </kit.Box>
    ),
  })

const nothing = () => null

/** The refs a row shows, and how: the app has no room there for all of them, nor for long names. */
export function refsIn(m: Pick<Model, 'settings'>, refs: Ref[]): Ref[] {
  const { remotes, tags } = m.settings
  return refs.filter(r => (r.kind === 'tag' ? tags : r.kind === 'remote' ? remotes : true))
}

export function refChip(kit: Kit, m: Pick<Model, 'settings'>, r: Ref, name: string, color: string) {
  if (r.kind === 'tag') return chip(kit, r.full, name, TAG_COLOR, { icon: 'tag' })
  if (r.kind === 'remote') return chip(kit, r.full, name, color, { icon: 'cloud' })
  return chip(kit, r.full, r.synced && m.settings.remotes ? `${name} · ${r.synced}` : name, color, { icon: 'branch', isStrong: r.kind === 'head' })
}

/** The chips of a commit with their names whole, in as many lines as they take. */
function refLines(kit: Kit, m: Model, refs: Ref[], color: string, room: number): Part[] {
  const { Text } = kit
  const line = lineOf(kit)
  const around = 12 + 2 * EDGE + 4 // its icon and its sides
  const lines: { chips: RenderElement[]; width: number }[] = []
  for (const r of refs.slice(0, REFS_MAX)) {
    const aside = r.synced && m.settings.remotes ? widthOf(` · ${r.synced}`, SMALL) : 0
    const name = fit(r.name, SMALL, room - around - aside)
    const width = widthOf(name, SMALL) + aside + around
    const last = lines[lines.length - 1]
    if (last && last.width + GAP + width <= room) {
      last.chips.push(refChip(kit, m, r, name, color))
      last.width += GAP + width
    } else lines.push({ chips: [refChip(kit, m, r, name, color)], width })
  }
  const parts = lines.map(l => line(CHIP_LINE, () => l.chips))
  if (refs.length > REFS_MAX) {
    parts.push(
      line(TEXT_LINE, () => (
        <Text size="caption" dimColor>
          {m.t.moreRefs(refs.length - REFS_MAX)}
        </Text>
      )),
    )
  }
  return parts
}

const hostOf = (web: string): string | null => (/github/.test(web) ? 'GitHub' : /gitlab/.test(web) ? 'GitLab' : /bitbucket/.test(web) ? 'Bitbucket' : null)

/** Who and when, with what can be done to the commit at the end of it. */
function byline(kit: Kit, m: Model, commit: Commit, committer: string | null, web: string | null, room: number, acts: Acts): Part {
  const { Box, Svg, Text } = kit
  const { t } = m
  const actions: Tool[] = [
    { key: 'copy', name: 'copy', label: t.copyHash, press: press => acts.copy(commit, press.surface) },
    { key: 'mention', name: 'prompt', label: t.addToPrompt, press: () => acts.mention(commit) },
  ]
  if (web) actions.push({ key: 'web', name: 'web', label: t.openOn(hostOf(web)), press: press => acts.openWeb(`${web}/commit/${commit.hash}`, press.surface) })
  const { avatars } = m.settings
  const date = fullDate(commit.at, t)
  const whole = `${commit.hash.slice(0, 7)} · ${date}`
  const left = room - (avatars ? AVATAR + GAP : 0) - actions.length * (BUTTON + GAP)
  return lineOf(kit)(committer ? 58 : 42, () => [
    avatars ? <Svg source={avatar(commit.author, commit.email)} alt="" width={AVATAR} height={AVATAR} /> : null,
    <Box flexDirection="column" flexGrow={1} flexShrink={1} overflow="hidden">
      <Text size="footnote" weight="medium" wrap="truncate-end">
        {commit.author}
      </Text>
      <Text size="caption" dimColor tabular wrap="truncate-end">
        {[whole, date].find(text => widthOf(text, SMALL) <= left) ?? stamp(commit.at)}
      </Text>
      {committer ? (
        <Text size="caption" dimColor wrap="truncate-end">
          {t.committedBy(committer)}
        </Text>
      ) : null}
    </Box>,
    tools(kit, actions),
  ])
}

/** A line that shows more of what is above it, or less. `press` takes where the line stands in the pane. */
function more(kit: Kit, key: string, isOpen: boolean, text: string, press: (top: number) => unknown): Part {
  const { Text } = kit
  return lineOf(kit)(SUBROW, top => [
    glyph(kit, isOpen ? 'chevronUp' : 'chevron'),
    <Text size="caption" weight="medium" dimColor wrap="truncate-end">
      {text}
    </Text>,
    hit(kit, key, text, SUBROW, () => press(top)),
  ])
}

/** What is left out where there is too much of it. */
const rest = (kit: Kit, text: string): Part =>
  lineOf(kit)(SUBROW, () => (
    <kit.Text size="caption" dimColor>
      {text}
    </kit.Text>
  ))

const heightOf = (parts: Part[]): number => parts.reduce((sum, p) => sum + p.height, 0)

let laid: { body: string; room: number; lines: MessageLine[] } | null = null
/** The lines of a long message take a while, and each scroll asks for them. */
function linesOf(body: string, room: number): MessageLine[] {
  if (laid?.body !== body || laid.room !== room) laid = { body, room, lines: messageLines(body, TEXT, SMALL, room) }
  return laid.lines
}

function messagePart(kit: Kit, m: Model, body: string, room: number, acts: Acts): Part[] {
  const { Text } = kit
  const { t } = m
  const line = lineOf(kit)
  const lines = linesOf(body, room)
  const drawn = (list: MessageLine[]) =>
    list.map(({ kind, text, left }) =>
      kind === 'gap'
        ? line(GAP, nothing)
        : line(
            TEXT_LINE,
            () => (
              <Text size={kind === 'code' ? 'caption' : 'footnote'} mono={kind === 'code' || undefined} weight={kind === 'strong' ? 'semibold' : undefined} wrap="truncate-end">
                {text}
              </Text>
            ),
            left,
          ),
    )
  if (lines.length <= MESSAGE.most) return drawn(lines)
  const isOpen = m.folds.message
  const first = drawn(lines.slice(0, MESSAGE.first))
  const others = drawn(lines.slice(MESSAGE.first, MESSAGE_MAX))
  const hidden = lines.length - MESSAGE_MAX
  if (hidden > 0) others.push(rest(kit, t.moreLines(hidden)))
  const text = isOpen ? t.lessMessage : hidden > 0 ? t.moreMessage : t.wholeMessage
  return [...first, ...(isOpen ? others : []), more(kit, 'fold:message', isOpen, text, top => acts.fold('message', isOpen ? top - heightOf(others) : undefined))]
}

type Folder = { path: string; files: FileChange[] }

const slashOf = (path: string): number => path.replace(/\/$/, '').lastIndexOf('/')

/** The files by folder, each before those inside it; null where that would only make the list longer. */
export function foldersOf(files: FileChange[]): Folder[] | null {
  const folders = new Map<string, Folder>()
  for (const f of files) {
    const path = f.path.slice(0, Math.max(0, slashOf(f.path)))
    const folder = folders.get(path) ?? { path, files: [] }
    folder.files.push(f)
    folders.set(path, folder)
  }
  if (files.length < 5 || folders.size * 2 > files.length) return null
  return [...folders.values()].sort((a, b) => (a.path < b.path ? -1 : 1))
}

type Counts = { added: number | null; removed: number | null }

const sumOf = (files: FileChange[]) => files.reduce((sum, f) => ({ added: sum.added + (f.added ?? 0), removed: sum.removed + (f.removed ?? 0) }), { added: 0, removed: 0 })

function filesPart(kit: Kit, m: Model, files: FileChange[], isKnown: boolean, commit: Commit | null, room: number, acts: Acts): Part[] {
  const { Box, Text } = kit
  const { folds, t } = m
  const line = lineOf(kit)
  const total = sumOf(files)
  // Two columns as wide as the totals: each count stands under its own.
  const columnOf = (n: number) => (n > 0 ? Math.ceil(((widthOf(`+${t.lines(n)}`, SMALL) + 1) / CELL) * 10) / 10 : 0)
  const columns = { added: columnOf(total.added), removed: columnOf(total.removed) }
  const count = (n: number | null, width: number, sign: string, color: string) =>
    width > 0 ? (
      <Box width={width} flexShrink={0} justifyContent="flex-end">
        {n ? (
          <Text size="caption" color={color} tabular>
            {sign}
            {t.lines(n)}
          </Text>
        ) : null}
      </Box>
    ) : null
  const counts = ({ added, removed }: Counts) => [count(added, columns.added, '+', 'diffAdded'), count(removed, columns.removed, '−', 'diffRemoved')]
  const roomLeft = room - (columns.added + columns.removed) * CELL - 2 * GAP - ICON - GAP

  const fileContent = (f: FileChange, isInFolder: boolean): Content => {
    const slash = slashOf(f.path)
    const { icon, color } = CHANGES[f.status] ?? CHANGED
    const folder = f.path.slice(0, Math.max(0, slash))
    const name = f.path.slice(slash + 1)
    // A moved file says where from: its old name alone, where the folder is the same.
    const from = f.from && (slashOf(f.from) === slash && f.from.slice(0, slash + 1) === f.path.slice(0, slash + 1) ? f.from.slice(slash + 1) : f.from)
    const left = roomLeft - (isInFolder ? ICON + GAP : 0) - widthOf(name, TEXT) - GAP
    const told = (path: string, room: number) => (room > 40 ? fitPath(path, SMALL, room) : '')
    const old = from ? told(from, left - widthOf(t.wasNamed(''), SMALL)) : ''
    const aside = old ? t.wasNamed(old) : isInFolder || !folder ? '' : told(folder, left)
    return [
      glyph(kit, icon, color),
      <Text size="footnote" strikethrough={f.status === 'D' || undefined} wrap="truncate-end">
        {name}
      </Text>,
      <Box flexGrow={1} flexShrink={100} overflow="hidden">
        {aside ? (
          <Text size="caption" dimColor wrap="truncate-end">
            {aside}
          </Text>
        ) : null}
      </Box>,
      // A file taken out of git and kept in the folder is there twice: deleted, and untracked.
      hit(kit, `${f.status === 'D' ? 'gone' : 'file'}:${f.path}`, t.fileLabel(f.path, t.fileWords[f.status] ?? t.fileWords.M ?? ''), SUBROW, () => acts.openDiff(commit, f)),
      // Over the button of the row, or the pointer would not reach it.
      f.isStaged ? mark(kit, `staged:${f.path}`, 'check', t.staged, '#2b9d63') : null,
      ...counts(f),
    ]
  }
  /** `files` is how many of them a line tells. */
  type FileLine = { part: Part; files: number }
  const fileLine = (f: FileChange, isInFolder: boolean): FileLine => ({ files: 1, part: line(SUBROW, () => fileContent(f, isInFolder), isInFolder ? ICON + GAP : 0) })
  const folderLine = (folder: Folder, isClosed: boolean): FileLine => ({
    files: isClosed ? folder.files.length : 0,
    part: line(SUBROW, () => [
      glyph(kit, isClosed ? 'chevronRight' : 'chevron'),
      <Text size="caption" weight="medium" dimColor wrap="truncate-end">
        {fitPath(folder.path, SMALL, roomLeft - 30)}
      </Text>,
      <Box flexGrow={1}>
        {isClosed ? (
          <Text size="caption" dimColor tabular>
            {t.lines(folder.files.length)}
          </Text>
        ) : null}
      </Box>,
      // Open, its files say it.
      ...counts(isClosed ? sumOf(folder.files) : { added: null, removed: null }),
      hit(kit, `folder:${folder.path}`, t.filesIn(folder.path), SUBROW, () => acts.fold({ folder: folder.path })),
    ]),
  })

  const folders = foldersOf(files)
  const lines = folders
    ? folders.flatMap(folder => {
        const isClosed = folds.closed.includes(folder.path)
        const inside = isClosed ? [] : folder.files.map(f => fileLine(f, folder.path !== ''))
        return folder.path ? [folderLine(folder, isClosed), ...inside] : inside
      })
    : files.map(f => fileLine(f, false))
  const parts = [
    line(SUBROW + 4, () => [
      <Box flexGrow={1}>
        <Text size="caption" weight="semibold">
          {!isKnown ? t.readingFiles : files.length === 0 ? t.noFiles : t.files(files.length)}
        </Text>
      </Box>,
      ...counts(total),
    ]),
  ]
  if (lines.length <= FILES.most) return [...parts, ...lines.map(l => l.part)]
  const isOpen = folds.files
  const others = lines.slice(FILES.first, FILES_MAX).map(l => l.part)
  const hidden = lines.slice(FILES_MAX).reduce((sum, l) => sum + l.files, 0)
  if (hidden > 0) others.push(rest(kit, t.moreFiles(hidden)))
  const text = isOpen ? t.fewerFiles : hidden > 0 ? t.showMoreFiles : t.allFiles(files.length)
  parts.push(...lines.slice(0, FILES.first).map(l => l.part), ...(isOpen ? others : []))
  parts.push(more(kit, 'fold:files', isOpen, text, top => acts.fold('files', isOpen ? top - heightOf(others) : undefined)))
  return parts
}

export type OpenRow = {
  /** Null for the uncommitted changes. */
  commit: Commit | null
  detail: Detail | null
  /** Those of the commit that its row had no room to name in full. */
  refs: Ref[]
  color: string
  web: string | null
  /** The width of the graph beside, in pixels. */
  lanes: number
}

export function opened(kit: Kit, m: Model, { commit, detail: read, refs, color, web, lanes }: OpenRow, acts: Acts): Opened {
  const { Text } = kit
  const line = lineOf(kit)
  const detail = read?.hash === (commit?.hash ?? WORKTREE) ? read : null
  const room = Math.max(120, m.columns * COLUMN_PX - lanes - GAP - EDGE)
  const gap = (height: number) => line(height, nothing)
  const parts: Part[] = []
  if (commit) {
    // GitHub signs what is merged on its site.
    const committer = !detail?.committer || detail.committer === commit.author || detail.committer === 'GitHub' ? null : detail.committer
    parts.push(gap(6))
    const title = wrap(commit.subject || m.t.noSubject, TITLE, room)
    const isParagraph = title.length > TITLE_MAX
    const shown = isParagraph ? [...title.slice(0, TITLE_MAX - 1), '…'] : title
    // What a title that long leaves out is told as the start of the message.
    const message = [isParagraph ? commit.subject : '', detail?.body ?? ''].filter(Boolean).join('\n\n')
    for (const text of shown) {
      parts.push(
        line(TITLE_LINE, () => (
          <Text size="body" weight="semibold" wrap="truncate-end">
            {text}
          </Text>
        )),
      )
    }
    parts.push(gap(2), byline(kit, m, commit, committer, web, room, acts), ...refLines(kit, m, refs, color, room))
    if (message) parts.push(gap(4), ...messagePart(kit, m, message, room, acts))
    parts.push(gap(6))
  }
  parts.push(...filesPart(kit, m, detail?.files ?? [], detail !== null && !detail.isLoading, commit, room, acts), gap(10))
  return {
    height: heightOf(parts),
    rows: (width, near, start) => {
      const rows: RenderElement[] = []
      const kept = m.thrift === 0 ? start + TOP : start
      let y = start
      let left = 0
      const leave = () => {
        if (left > 0) rows.push(<kit.Box flexShrink={0} minHeight={held(left)} />)
        left = 0
      }
      for (const part of parts) {
        const isNear = y + part.height >= near.from && y <= near.to
        if (!isNear && y >= kept) left += part.height
        else {
          leave()
          rows.push(part.node(width, y))
        }
        y += part.height
      }
      leave()
      return rows
    },
  }
}
