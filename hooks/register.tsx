import { atom, read, update } from 'claude-code'
import type { Elements, EngineInterface, Register } from 'claude-code'

import type { Commit, FileChange, Screen, GraphSettings, Snapshot } from '../types'
import { branchActsOf, GONE } from './branch-acts'
import { FOLDED } from './commit'
import { baseName, detailOf, diffOf, fetchAll, type Pulse, pulseOf, rootOf, searchCommits, sizeOf, snapshotOf, worktreeOf } from './git'
import { WORKTREE } from './layout'
import { type Kit, LINE_PX } from './parts'
import { reveal } from './reveal'
import { branchTop, MENU_PX, settingsScreen } from './screens'
import { DEFAULTS, ROW_PX, settingsOf } from './settings'
import { type Strings, stringsOf } from './strings'
import { type Acts, diffPane, draw, type Fold, glance, openHeight, rowKey, type Surface } from './view'

const PANE = 'commit-graph'
const DIFF_PANE = 'commit-graph-diff'
/** The shortest wait a person can set; the settings say how many of these to let pass. */
const TICK_MS = 1_000
/** Between two looks at a folder that is no repo, for a pane waiting to open. */
const WAIT_MS = 10_000
/** Git works at most one part of the time in this many and one. */
const REST = 4
/** Long enough to see where a new commit landed. */
const FRESH_MS = 6_000
const TYPING_MS = 250
const DAY_MS = 86_400_000
/** The app takes 262144 characters; it adds its own marks to ours. */
const TREE_CHARS = 215_000
/** How far past the screen's edges to draw, in screens, and how much to leave out: less and less, until the app takes it. */
const BEST = { reach: 1.5, thrift: 0 }
const LESSER = [
  { reach: 1, thrift: 0 },
  { reach: 0.5, thrift: 0 },
  { reach: 0.5, thrift: 1 },
  { reach: 0.25, thrift: 2 },
  { reach: 0, thrift: 2 },
  // On a screen taller than most, a blank edge rather than nothing at all.
  { reach: -0.15, thrift: 2 },
]
/** Older commits are read when fewer pixels than this are left under the screen, so that a quick scroll does not meet the end. */
const AHEAD_PX = 3_000
const snapshot = atom({ plugin: 'commit-graph', key: 'snapshot' } as const, null, { shape: 'snapshot-2' })
const watch = atom(
  { plugin: 'commit-graph', key: 'watch' } as const,
  { filter: null, page: 0, error: null, isLoaded: false },
  { shape: 'watch-1' },
)
const selected = atom({ plugin: 'commit-graph', key: 'selected' } as const, null)
const detail = atom({ plugin: 'commit-graph', key: 'detail' } as const, null, { shape: 'detail-1' })
const folds = atom({ plugin: 'commit-graph', key: 'folds' } as const, FOLDED, { shape: 'folds-1' })
const found = atom({ plugin: 'commit-graph', key: 'found' } as const, null, { shape: 'found-1' })
const diff = atom({ plugin: 'commit-graph', key: 'diff' } as const, null, { shape: 'diff-2' })
const screen = atom({ plugin: 'commit-graph', key: 'screen' } as const, 'graph')
const branchQuery = atom({ plugin: 'commit-graph', key: 'branchQuery' } as const, '')
const menu = atom({ plugin: 'commit-graph', key: 'menu' } as const, null, { shape: 'menu-2' })
const deleted = atom({ plugin: 'commit-graph', key: 'deleted' } as const, [], { shape: 'deleted-1' })
const settings = atom({ plugin: 'commit-graph', key: 'settings' } as const, DEFAULTS, { shape: 'settings-1' })
const isFetching = atom({ plugin: 'commit-graph', key: 'isFetching' } as const, false)
const isDismissed = atom({ plugin: 'commit-graph', key: 'isDismissed' } as const, false)
const now = atom({ plugin: 'commit-graph', key: 'now' } as const, 0)

// Module state: a reload loses it, which costs one more reading of the repo.
let lastKey = ''
let isReading = false
let isStale = false
/** What git last said, which is enough to read older commits. */
let lastPulse: { root: string; pulse: Pulse } | null = null
/** Where the pane was last seen scrolled to, in lines. */
let scrolled = { offset: 0, bodyRows: 0 }
/** No reading before this time. */
let restsUntil = 0
/** Commits already shown, by the view they were shown in: what is not there is new. */
let seen: { view: string; hashes: Set<string> } = { view: '', hashes: new Set() }
let typed = 0
let sessionRoot: { cwd: string; root: string | null } = { cwd: '', root: null }
/** The pane has no repo to show, and opens by itself with one: the session left its repo, or started outside of one. */
let isWaiting = false
/** The folder last looked at while waiting. */
let waitedIn = ''

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error))
const words = async ($: EngineInterface): Promise<Strings> => stringsOf((await read($, settings)).language)

/** Other sessions may have changed them since. */
async function loadSettings($: EngineInterface): Promise<GraphSettings> {
  const kept = settingsOf(await $.store.get('settings'))
  if (JSON.stringify(kept) !== JSON.stringify(await read($, settings))) await update($, settings, () => kept)
  return kept
}

async function saveSettings($: EngineInterface, next: GraphSettings): Promise<void> {
  const before = await read($, settings)
  await $.store.set('settings', next)
  await update($, settings, () => next)
  if (before.view !== next.view) await update($, watch, w => ({ ...w, filter: null, page: 0 }))
  await refresh($)
}

/** The repo to draw: the one the session works in. */
async function currentRoot($: EngineInterface): Promise<string | null> {
  const cwd = await $.session.cwd()
  // A folder that is no repo may become one, so only a found root is kept.
  if (sessionRoot.cwd !== cwd || !sessionRoot.root) sessionRoot = { cwd, root: await rootOf($, cwd) }
  return sessionRoot.root
}

function freshOf(view: string, commits: Commit[]): string[] {
  const isSame = seen.view === view
  const fresh = isSame ? commits.filter(c => !seen.hashes.has(c.hash)).map(c => c.hash) : []
  seen = { view, hashes: new Set([...(isSame ? seen.hashes : []), ...commits.map(c => c.hash)]) }
  return fresh
}

/** One look at the repo. It writes, and so redraws, only when something moved. For older commits alone, git is not asked what moved. */
async function look($: EngineInterface, isForOlder: boolean): Promise<void> {
  const root = await currentRoot($)
  if (!root) {
    const folder = await $.session.cwd()
    if (lastKey === `none:${folder}`) return
    lastKey = `none:${folder}`
    await update($, snapshot, () => null)
    await update($, watch, w => ({ ...w, error: null, isLoaded: true }))
    if (await isOpen($)) {
      isWaiting = true
      await $.ui.close({ id: PANE })
    }
    return
  }
  const shown = await read($, snapshot)
  if (shown && shown.root !== root) {
    await startOver($) // the session moved to another repo
    await update($, deleted, () => [])
  }
  const { view, order, remotes, tags } = await read($, settings)
  const { filter: chosen, page, error, isLoaded } = await read($, watch)
  const filter = chosen ?? view
  const pulse = isForOlder && lastPulse?.root === root ? lastPulse.pulse : await pulseOf($, root)
  lastPulse = { root, pulse }
  const place = JSON.stringify([root, filter, page, order, remotes, tags])
  const key = place + JSON.stringify(pulse)
  if (key === lastKey && !error) return
  const seenNow = await snapshotOf($, root, pulse, { filter, page, order, remotes, tags })
  const fresh = freshOf(place, seenNow.commits)
  const next: Snapshot = { ...seenNow, fresh }
  lastKey = key
  await update($, snapshot, () => next)
  if (error || !isLoaded) await update($, watch, w => ({ ...w, error: null, isLoaded: true }))
  if (fresh.length > 0) {
    $.clock.after(FRESH_MS, () => update($, snapshot, s => (s ? { ...s, fresh: s.fresh.filter(h => !fresh.includes(h)) } : s)))
  }
  const open = await read($, menu)
  if (open && open.of !== GONE && !next.branches.some(b => b.full === open.of)) await update($, menu, () => null)
  // The branch looked at was deleted: the page read is already the one of all branches.
  if (filter.startsWith('refs/') && !next.branches.some(b => b.full === filter)) {
    await update($, watch, w => (w.filter === filter ? { ...w, filter: 'all', page: 0 } : w))
  }
  await followSelection($, next)
}

/** Another repo: nothing chosen in the last one holds. */
async function startOver($: EngineInterface): Promise<void> {
  ++typed
  await update($, selected, () => null)
  await update($, found, () => null)
  await update($, menu, () => null)
  await update($, watch, w => ({ ...w, filter: null, page: 0, error: null }))
}

/** What is open follows the repo: the uncommitted files move, a rewritten commit goes. */
async function followSelection($: EngineInterface, s: Snapshot): Promise<void> {
  const open = await read($, selected)
  if (open === null) return
  if (open === WORKTREE) {
    if (s.changes.length === 0) await update($, selected, () => null)
    else await loadDetail($, s, open)
  } else if (!s.commits.some(c => c.hash === open) && !(await read($, found))) await update($, selected, () => null)
}

/** Whether the end of the graph is near the screen with older commits left; if so, the next look reads them. */
async function wantsOlder($: EngineInterface): Promise<boolean> {
  const s = await read($, snapshot)
  const { page, error } = await read($, watch)
  if (!s?.hasOlder || error || sizeOf(page + 1) === sizeOf(page)) return false
  if ((await read($, screen)) !== 'graph' || (await read($, found))) return false
  const { rowHeight } = await read($, settings)
  const screenEnd = (scrolled.offset + scrolled.bodyRows) * LINE_PX
  if (scrolled.bodyRows === 0 || s.commits.length * ROW_PX[rowHeight] + openHeight() - screenEnd > AHEAD_PX) return false
  await update($, watch, w => ({ ...w, page: page + 1 }))
  return true
}

const refresh = ($: EngineInterface): Promise<void> => {
  isStale = true
  return catchUp($)
}

/** Reads what moved, then older commits for as long as the screen is near the end. One reading at a time. */
async function catchUp($: EngineInterface): Promise<void> {
  if (isReading) return
  isReading = true
  try {
    while (isStale || (await wantsOlder($))) {
      const isForOlder = !isStale
      isStale = false
      await look($, isForOlder)
    }
  } catch (error) {
    const text = messageOf(error)
    lastKey = ''
    await update($, watch, w => (w.error === text ? w : { ...w, error: text, isLoaded: true }))
  } finally {
    isReading = false
  }
}

const isOpen = async ($: EngineInterface): Promise<boolean> => (await $.ui.panes()).some(p => p.id === PANE)

async function poll($: EngineInterface): Promise<void> {
  if (isReading) return
  const isShown = await isOpen($)
  if (!isShown && !isWaiting) return // closed: ask git nothing
  const start = await $.clock.now()
  const cwd = await $.session.cwd()
  const hasMoved = !isShown && cwd !== waitedIn
  if (start < restsUntil && !hasMoved) return
  const { refresh: seconds, autoFetch } = await loadSettings($)
  if (!isShown) {
    waitedIn = cwd
    restsUntil = start + WAIT_MS - TICK_MS / 2
    if (!(await currentRoot($))) return
    await openPane($)
  }
  const minute = Math.floor(start / 60_000) * 60_000
  if ((await read($, now)) !== minute) await update($, now, () => minute)
  await refresh($)
  const end = await $.clock.now()
  // A tick comes a little early or late; a repo slow to read is read less often.
  restsUntil = Math.max(start + Number(seconds) * 1_000 - TICK_MS / 2, end + (end - start) * REST)
  if (autoFetch !== 'off') await fetchWhenDue($, Number(autoFetch) * 60_000, end)
}

async function findCommit($: EngineInterface, hash: string): Promise<Commit | null> {
  const s = await read($, snapshot)
  const f = await read($, found)
  return s?.commits.find(c => c.hash === hash) ?? f?.commits.find(c => c.hash === hash) ?? null
}

async function loadDetail($: EngineInterface, s: Snapshot, hash: string): Promise<void> {
  try {
    const commit = hash === WORKTREE ? null : await findCommit($, hash)
    const next = commit
      ? await detailOf($, s.root, commit)
      : { hash, body: '', committer: '', files: await worktreeOf($, s.root, s.changes), isLoading: false }
    if ((await read($, selected)) === hash) await update($, detail, () => next)
  } catch (error) {
    $.ui.toast(messageOf(error))
  }
}

/** What closes above the screen pulls up what is on it. Where that takes what was pressed out of sight, the pane follows. */
async function follow($: EngineInterface, hash: string | null, top: number | undefined): Promise<void> {
  if (hash && top !== undefined && top < scrolled.offset * LINE_PX) await bringUp($, rowKey(hash))
}

async function select($: EngineInterface, hash: string, top?: number): Promise<void> {
  const isOpen = (await read($, selected)) === hash
  await update($, folds, () => FOLDED)
  await update($, selected, () => (isOpen ? null : hash))
  const s = await read($, snapshot)
  await Promise.all([!isOpen && s ? loadDetail($, s, hash) : null, follow($, hash, top)])
}

async function search($: EngineInterface, text: string): Promise<void> {
  const query = text.trim()
  const turn = ++typed
  if (query.length < 2) {
    if (await read($, found)) await update($, found, () => null)
    return
  }
  await $.clock.sleep(TYPING_MS)
  if (turn !== typed) return // more was typed meanwhile
  const s = await read($, snapshot)
  if (!s) return
  await update($, found, f => ({ query, commits: f?.commits ?? [], isLoading: true }))
  try {
    const commits = await searchCommits($, s.root, query)
    if (turn === typed) await update($, found, () => ({ query, commits, isLoading: false }))
  } catch (error) {
    if (turn === typed) await update($, found, () => ({ query, commits: [], isLoading: false }))
    $.ui.toast(messageOf(error))
  }
}

/** Typed with the branches open, a search shows what it finds. */
async function searchFrom($: EngineInterface, text: string): Promise<void> {
  if (text.trim() && (await read($, screen)) === 'branches') await show($, 'graph')
  await search($, text)
}

function toTop($: EngineInterface): Promise<unknown> {
  scrolled = { ...scrolled, offset: 0 }
  return $.ui.scroll({ in: PANE, to: 'start' }).catch(() => undefined)
}

async function show($: EngineInterface, next: Screen): Promise<void> {
  await update($, branchQuery, () => '')
  await update($, menu, () => null)
  await update($, screen, () => next)
  await toTop($)
}

async function openWeb($: EngineInterface, url: string, surface: Surface): Promise<void> {
  const { platform } = await $.session.info()
  const opener = surface !== 'desktop' ? null : platform === 'macos' ? 'open' : platform === 'linux' ? 'xdg-open' : null
  const ran = opener ? await $.process.run([opener, url], { timeoutMs: 10_000 }).catch(() => null) : null
  if (ran?.exitCode === 0) return
  const t = await words($)
  const { isCopied } = await $.ui.copy({ text: url, surface })
  $.ui.toast(isCopied ? t.linkCopied : t.notCopied)
}

async function fetchRepo($: EngineInterface, isAsked: boolean): Promise<void> {
  const s = await read($, snapshot)
  if (!s || (await read($, isFetching))) return
  await update($, isFetching, () => true)
  try {
    const problem = await fetchAll($, s.root)
    if (problem && isAsked) $.ui.toast(`Fetch: ${problem}`)
    if (isAsked) lastKey = '' // read again, even where nothing seems to have moved
    await refresh($)
  } catch (error) {
    if (isAsked) $.ui.toast(`Fetch: ${messageOf(error)}`)
  } finally {
    await update($, isFetching, () => false)
  }
}

/** The times are kept for all sessions, so that two on one repo do not both fetch. */
async function fetchWhenDue($: EngineInterface, every: number, time: number): Promise<void> {
  const root = (await read($, snapshot))?.root
  if (!root) return
  const kept = ((await $.store.get('fetchedAt')) ?? {}) as Record<string, number>
  const last = kept[root]
  if (last !== undefined && time - last < every) return
  const recent = Object.entries(kept).filter(([, at]) => time - at < DAY_MS)
  await $.store.set('fetchedAt', { ...Object.fromEntries(recent), [root]: time })
  await fetchRepo($, false)
}

function bringUp($: EngineInterface, key: string): Promise<void> {
  return reveal(key, {
    go: to => $.ui.scroll({ in: PANE, to, block: 'center' }).then(({ deny }) => deny === undefined, () => false),
    offset: () => scrolled.offset,
    sleep: ms => $.clock.sleep(ms),
  })
}

/** Shows the commit the work stands on, wherever the page and the filter are. */
async function goToHead($: EngineInterface): Promise<void> {
  const oid = (await read($, snapshot))?.branch.oid
  if (!oid) return
  ++typed
  await update($, found, () => null)
  await update($, screen, () => 'graph')
  if (!(await read($, snapshot))?.commits.some(c => c.hash === oid)) {
    await update($, watch, w => ({ ...w, filter: 'head', page: 0 }))
    await refresh($)
  }
  if ((await read($, selected)) !== oid) await select($, oid)
  await bringUp($, rowKey(oid))
}

async function fold($: EngineInterface, part: Fold, top?: number): Promise<void> {
  await update($, folds, f => {
    if (typeof part === 'string') return { ...f, [part]: !f[part] }
    const { folder } = part
    return { ...f, closed: f.closed.includes(folder) ? f.closed.filter(path => path !== folder) : [...f.closed, folder] }
  })
  await follow($, await read($, selected), top)
}

async function openDiff($: EngineInterface, commit: Commit | null, file: FileChange): Promise<void> {
  const s = await read($, snapshot)
  if (!s) return
  try {
    const { context } = await read($, settings)
    const next = await diffOf($, s.root, commit, file, context)
    await update($, diff, () => next)
    await $.ui.open({ id: DIFF_PANE, title: baseName(file.path) })
  } catch (error) {
    $.ui.toast(messageOf(error))
  }
}

/** Whether the menu of a branch would run past the foot of the screen, with more room over its row. */
async function isTight($: EngineInterface, full: string): Promise<boolean> {
  const s = await read($, snapshot)
  const top = s ? branchTop(s, await read($, branchQuery), (await read($, settings)).remotes, full) : null
  if (top === null || scrolled.bodyRows === 0) return false
  const over = top - scrolled.offset * LINE_PX
  const under = scrolled.bodyRows * LINE_PX - over
  return under < MENU_PX && over > under
}

/** Under a branch just made, or in a pane too short, the menu would be out of sight. */
async function revealMenu($: EngineInterface, full: string): Promise<void> {
  const s = await read($, snapshot)
  const top = s ? branchTop(s, await read($, branchQuery), (await read($, settings)).remotes, full) : null
  if (top === null || scrolled.bodyRows === 0) return
  const from = scrolled.offset * LINE_PX
  if (top > from && top + MENU_PX < from + scrolled.bodyRows * LINE_PX) return
  await bringUp($, `menu:${full}`)
}

async function copyText($: EngineInterface, t: Strings, text: string, name: string, surface: Surface): Promise<void> {
  const { isCopied } = await $.ui.copy({ text, surface })
  $.ui.toast(isCopied ? t.copied(name) : t.notCopied)
}

function actsOf($: EngineInterface, t: Strings): Acts {
  return {
    select: (hash, top) => select($, hash, top),
    filter: async value => {
      await startOver($)
      await update($, watch, w => ({ ...w, filter: value }))
      await show($, 'graph')
      await refresh($)
    },
    search: query => void searchFrom($, query),
    narrow: query => void update($, branchQuery, () => query),
    refresh: () => fetchRepo($, true),
    openDiff: (commit, file) => openDiff($, commit, file),
    fold: (part, top) => fold($, part, top),
    copy: (commit, surface) => copyText($, t, commit.hash, commit.hash.slice(0, 7), surface),
    copyText: (text, surface) => copyText($, t, text, text, surface),
    branch: branchActsOf($, {
      t,
      snapshot: () => read($, snapshot),
      menu: () => read($, menu),
      setMenu: next => update($, menu, () => next),
      deleted: () => read($, deleted),
      setDeleted: next => update($, deleted, () => next),
      refresh: () => refresh($),
      isTight: full => isTight($, full),
      reveal: full => void revealMenu($, full).catch(() => undefined), // a reload cuts it short
      renamed: (from, to) => update($, watch, w => (w.filter === from ? { ...w, filter: to } : w)),
    }),
    mention: commit => $.prompt.fill({ text: t.mention(commit.hash.slice(0, 10), commit.subject), mode: 'insert' }),
    show: next => show($, next),
    goToHead: () => goToHead($),
    openWeb: (url, surface) => openWeb($, url, surface),
    set: async (key, value) => saveSettings($, { ...(await read($, settings)), [key]: value }),
    reset: () => saveSettings($, DEFAULTS),
  }
}

async function openPane($: EngineInterface): Promise<void> {
  isWaiting = false
  waitedIn = ''
  await $.ui.open({ id: PANE, title: (await words($)).title })
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const { autoOpen, language } = await loadSettings($)
    // Cut short by a reload, a fetch or a change to a branch never says it ended.
    await update($, isFetching, () => false)
    await update($, menu, () => null)
    await $.command.register({ name: 'commit-graph', description: stringsOf(language).commandHint })
    // The desktop app starts a session ahead, in an empty folder of its own, and
    // moves it to the project at the first message, with no second start: the
    // repo may well come later.
    isWaiting = autoOpen && !(await read($, isDismissed)) && !(await isOpen($))
    void poll($)
    $.clock.every(TICK_MS, () => poll($))
    return next(e)
  })

  on('ui.close', { id: PANE }, async ($, e, next) => {
    if (e.origin.kind === 'person') {
      isWaiting = false
      await update($, isDismissed, () => true)
    }
    return next(e)
  })

  on('ui.scroll', { component: 'Pane', requestId: PANE }, ($, e, next) => {
    scrolled = { offset: e.offset, bodyRows: e.bodyRows }
    void catchUp($)
    return next(e)
  })

  on('command.run', { command: 'commit-graph' }, async $ => {
    const t = await words($)
    if (!(await currentRoot($))) return { text: t.noRepo }
    await update($, isDismissed, () => false)
    await openPane($)
    await refresh($)
    const s = await read($, snapshot)
    return { text: s ? t.openedRepo(s.name) : ((await read($, watch)).error ?? t.noRepo) }
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const set = await read($, settings)
    const t = stringsOf(set.language)
    if (e.surface === 'terminal') {
      const { Text } = $.ui.resolve(e)
      return <Text dimColor>{t.terminal}</Text>
    }
    const kit = $.ui.resolve(e) as Elements['desktop'] as Kit
    const acts = actsOf($, t)
    const isWidget = e.props.placement === 'widget'
    const current = await read($, screen)
    // Nothing of the repo is read here, so a commit landing meanwhile redraws no open menu.
    if (current === 'settings' && !isWidget) return settingsScreen(kit, set, t, acts)
    const model = {
      snapshot: await read($, snapshot),
      watch: await read($, watch),
      now: (await read($, now)) || (await $.clock.now()),
      settings: set,
      t,
    }
    if (isWidget) return glance(kit, model)
    const full = {
      ...model,
      screen: current,
      query: await read($, branchQuery),
      menu: await read($, menu),
      deleted: await read($, deleted),
      selected: await read($, selected),
      detail: await read($, detail),
      folds: await read($, folds),
      found: await read($, found),
      isFetching: await read($, isFetching),
      columns: e.props.bodyColumns,
    }
    const { offset, bodyRows } = e.props.scroll
    scrolled = { offset, bodyRows }
    const bodyPx = bodyRows * LINE_PX
    // Each scroll asks for a drawing, so only the rows near the screen are in it: all of them would be
    // past what the app takes.
    const drawn = ({ reach, thrift }: typeof BEST) => {
      const near = { from: (offset - bodyRows * reach) * LINE_PX, to: (offset + bodyRows * (1 + reach)) * LINE_PX }
      return draw(kit, { ...full, bodyPx, near, thrift }, acts)
    }
    let tree = drawn(BEST)
    for (const next of LESSER) {
      if (JSON.stringify(tree).length <= TREE_CHARS) break
      tree = drawn(next)
    }
    return tree
  })

  on('ui.render', { component: 'Pane', requestId: DIFF_PANE }, async ($, e) => diffPane($.ui.resolve(e), await read($, diff), await words($)))
}
