import { type Engine, expect, mock, type Mounted, test } from 'claude-code/testing'
import type { On } from 'claude-code'

import { MOST } from './git'
import { LINE_PX } from './parts'
import { ROW_PX } from './settings'
import { rowKey } from './view'

const PANE = {
  plugin: 'commit-graph',
  component: 'Pane',
  requestId: 'commit-graph',
  surface: 'desktop',
  props: { title: 'Commits', isFocused: false, bodyColumns: 60, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} },
} as const

const hashOf = (n: number) => String(n).repeat(40)
const HEAD = hashOf(3)

/** The strip under the text box, where the mod puts its button. */
const STRIP = { plugin: 'commit-graph', component: 'SessionMode', requestId: 'session-mode', surface: 'desktop', props: { modes: [] } } as const

type Repo = { root: string | null; cwd: string; branches: string[]; deleted: string[]; platform: 'macos' | 'windows'; copied: string[]; status: string; log: string[]; asked: string[]; toasts: string[]; opened: string[]; stored: Map<string, unknown>; isBroken: boolean }

/** The engine and git, as this mod sees them: a repo of three commits on `main`. */
function repo(on: On, given: Partial<Repo> = {}) {
  const line = (n: number, subject: string, parent = n > 1 ? hashOf(n - 1) : '') => [hashOf(n), parent, 'Ada', 'ada@x', '100', subject].join('\x1f')
  const r = {
    root: '/code/app',
    cwd: '/code/app',
    branches: ['main'],
    deleted: [],
    platform: 'macos',
    copied: [],
    status: `# branch.oid ${HEAD}\0# branch.head main\0`,
    log: [line(3, 'third'), line(2, 'second'), line(1, 'first')],
    asked: [],
    toasts: [],
    opened: [],
    stored: new Map<string, unknown>(),
    isBroken: false,
    ...given,
  } as Repo
  const clock = mock.clock(on, { now: 200_000 })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('command.run', () => ({ text: '' }))
  on('session.cwd', () => ({ value: r.cwd }))
  on('session.info', () => ({ value: { platform: r.platform } as never }))
  on('ui.copy', (_, e) => {
    r.copied.push(e.text)
    return { value: { isCopied: true } }
  })
  on('command.register', () => ({ value: { command: 'commit-graph' } }))
  on('store.get', (_, e) => ({ value: r.stored.get(e.key) }))
  on('store.set', (_, e) => {
    r.stored.set(e.key, e.value)
    return { value: undefined }
  })
  on('env.get', () => ({ value: '/home/me' }))
  on('ui.open', (_, e) => {
    r.opened.push(e.id)
    return { value: { isPlaced: true } }
  })
  on('ui.close', (_, e) => {
    r.opened = r.opened.filter(id => id !== e.id)
    return { value: undefined }
  })
  on('ui.panes', () => ({ value: r.opened.map(id => ({ id, title: id, isShown: true, isFocused: false, isPlaced: true })) }))
  on('ui.toast', (_, e) => {
    r.toasts.push(e.text)
    return { value: undefined }
  })
  on('process.run', (_, e) => {
    if (e.argv[0] === 'open') {
      r.asked.push(e.argv.join(' '))
      return { value: { exitCode: 0, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
    }
    const args = e.argv.slice(4)
    r.asked.push(args.join(' '))
    const out = (stdout: string, exitCode = 0) => ({ value: { exitCode, stdout, stderr: exitCode ? 'fatal: broken' : '', isStdoutTruncated: false, isStderrTruncated: false } })
    const root = e.init?.cwd === '/code/other' ? '/code/other' : e.init?.cwd === '/notes' ? null : r.root
    if (args[0] === 'rev-parse') return !root ? out('', 128) : args[1] === '--show-toplevel' ? out(`${root}\n`) : out(`${root}/.git\n`)
    if (args[0] === 'fetch') {
      // As git does: a branch gone from the remote stays here until pruned.
      if (args.includes('--prune')) r.branches = r.branches.filter(b => !r.deleted.includes(b))
      return out('')
    }
    if (args[0] === 'remote') return out('git@github.com:me/app.git\n')
    if (args[0] === 'status') return out(r.status, r.isBroken ? 128 : 0)
    if (args.some(a => a.startsWith('--author='))) return out('')
    if (args[0] === 'for-each-ref') return out(r.branches.map(b => `${HEAD}\x1f\x1frefs/${b.includes('origin/') ? 'remotes' : 'heads'}/${b}\x1f\n`).join(''))
    if (args[0] === 'log') {
      if (r.isBroken) return out('', 128)
      const numberOf = (name: string, none: number) => Number(args.find(a => a.startsWith(name))?.slice(name.length) ?? none)
      const from = numberOf('--skip=', 0)
      const listed = r.log.slice(from, from + numberOf('--max-count=', Infinity))
      return out(listed.filter(l => !args.some(a => a.startsWith('--grep=')) || l.includes('second')).join('\n'))
    }
    if (args[0] === 'show') return out('Ada\x1fWhy it was done.\n')
    if (args[0] === 'diff-tree' && args.includes('--name-status')) return out('M\0src/a.ts\0')
    if (args[0] === 'diff-tree' && args.includes('--numstat')) return out('2\t1\tsrc/a.ts\0')
    if (args[0] === 'diff-tree' || args[0] === 'diff') return out('@@ -1 +1 @@\n-a\n+b\n')
    return out('', 1)
  })
  return { r, clock, line }
}

const run = ($: Engine) =>
  $.command.run({ command: 'commit-graph', args: '', origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 80 } })

/** The person scrolls the pane down to so many pixels, and the app draws it there. */
async function scroll($: Engine, ui: Mounted<'desktop', 'Pane'>, px: number): Promise<void> {
  const offset = Math.round(px / LINE_PX)
  await $.ui.scroll({ component: 'Pane', requestId: PANE.requestId, offset, by: 1, bodyRows: 40, contentRows: 9_999, origin: { kind: 'person' } })
  await ui.redraw({ ...PANE.props, scroll: { offset, bodyRows: 40 } })
}

/** A straight history, the newest first: number `count` down to 1. */
const historyOf = (count: number, head = count) => {
  const hash = (n: number) => `${n}f`.padEnd(40, '0')
  const log = Array.from({ length: count }, (_, k) => count - k).map(n => [hash(n), n > 1 ? hash(n - 1) : '', 'Ada', 'ada@x', '100', `number ${n}`].join('\x1f'))
  return { hash, log, status: `# branch.oid ${hash(head)}\0# branch.head main\0` }
}

const start = { cwd: '/code/app', surface: 'desktop', isInteractive: false } as const

test('it opens in a repo and draws a row for each commit', async ($, on) => {
  const { r, clock } = repo(on)
  await $.session.start(start)
  await clock.settle()
  expect(r.opened).toEqual(['commit-graph'])

  const ui = await $.ui.mount(PANE)
  for (const subject of ['third', 'second', 'first']) expect(await ui.find({ type: 'Text', text: subject })).toBeDefined()
  expect(await ui.find({ key: rowKey(HEAD) })).toBeDefined()
  await ui.unmount()
})

test('a new commit shows by itself, and a still repo is not read again', async ($, on) => {
  const { r, clock, line } = repo(on)
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(PANE)

  const logs = () => r.asked.filter(a => a.startsWith('log')).length
  const before = logs()
  await clock.advance(6_000)
  expect(logs()).toBe(before)

  r.log.unshift(line(4, 'fourth'))
  r.status = `# branch.oid ${hashOf(4)}\0# branch.head main\0`
  await clock.advance(2_000)
  expect(await ui.find({ type: 'Text', text: 'fourth' })).toBeDefined()
  await ui.unmount()
})

test('a press opens a commit, a second one closes it, a file opens its diff', async ($, on) => {
  const { r, clock } = repo(on)
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(PANE)

  await ui.press({ key: rowKey(HEAD) })
  expect(await ui.find({ type: 'Text', text: 'Why it was done.' })).toBeDefined()
  // On two lines, a long name would push the rows below off their dots.
  expect((await ui.find({ type: 'Text', text: 'a.ts' }))?.props.wrap).toBe('truncate-end')
  await ui.press({ key: 'file:src/a.ts' })
  expect(r.opened).toContain('commit-graph-diff')

  await ui.press({ key: rowKey(HEAD) })
  expect(await ui.find({ key: 'file:src/a.ts' })).toBeUndefined()
  await ui.unmount()

  const diff = await $.ui.mount({ ...PANE, requestId: 'commit-graph-diff' })
  expect(await diff.find({ type: 'Code' })).toBeDefined()
  await diff.unmount()
})

test('an open commit is copied, or opened on the web, by buttons that say their name', async ($, on) => {
  const { r, clock } = repo(on)
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(PANE)
  expect(await ui.find({ key: 'copy' })).toBeUndefined()
  await ui.press({ key: rowKey(HEAD) })
  // A picture alone would say nothing to who cannot see it.
  for (const key of ['copy', 'mention', 'web']) {
    const button = await ui.find({ key, type: 'Button' })
    expect(String(button?.props.label).length).toBeGreaterThan(5)
  }
  await ui.press({ key: 'copy' })
  expect(r.copied).toEqual([HEAD])
  await ui.press({ key: 'web' })
  expect(r.asked).toContain(`open https://github.com/me/app/commit/${HEAD}`)

  // Where no browser can be opened, the address is copied.
  r.platform = 'windows'
  await ui.press({ key: 'web' })
  expect(r.copied.at(-1)).toBe(`https://github.com/me/app/commit/${HEAD}`)
  await ui.unmount()
})

test('uncommitted files have a row of their own', async ($, on) => {
  const { clock } = repo(on, { status: `# branch.oid ${HEAD}\0# branch.head main\0? notes.md\0` })
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(PANE)
  await ui.press({ key: 'row:worktree' })
  expect(await ui.find({ key: 'file:notes.md' })).toBeDefined()
  await ui.unmount()
})

test('a search shows what git finds, and an empty one the graph again', async ($, on) => {
  const { clock } = repo(on)
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(PANE)

  const typed = ui.input({ key: 'search', text: 'sec', kind: 'change' })
  await clock.advance(300)
  await typed
  expect(await ui.find({ key: rowKey(hashOf(2)) })).toBeDefined()
  expect(await ui.find({ key: rowKey(HEAD) })).toBeUndefined()

  await ui.input({ key: 'search', text: '', kind: 'change' })
  expect(await ui.find({ key: rowKey(HEAD) })).toBeDefined()
  await ui.unmount()
})

test('outside a repo nothing is shown, even when asked for', async ($, on) => {
  const { r, clock } = repo(on, { root: null })
  await $.session.start(start)
  await clock.settle()
  expect((await run($)).text).toBe('This folder is not a git repository.')
  await clock.advance(4_000)
  expect(r.opened).toEqual([])

  // The folder becomes one.
  r.root = '/code/app'
  expect((await run($)).text).toBe('Opened the commit graph of app.')
  expect(r.opened).toEqual(['commit-graph'])
})

test('the pane goes when the session leaves its repo, and comes back with it', async ($, on) => {
  const { r, clock } = repo(on)
  await $.session.start(start)
  await clock.settle()
  expect(r.opened).toEqual(['commit-graph'])
  r.cwd = '/notes'
  await clock.advance(4_000)
  expect(r.opened).toEqual([])
  r.cwd = '/code/other'
  await clock.advance(4_000)
  expect(r.opened).toEqual(['commit-graph'])
  expect((await run($)).text).toBe('Opened the commit graph of other.')
})

test('it opens by itself only where the settings say so', async ($, on) => {
  const { r, clock } = repo(on)
  r.stored.set('settings', { autoOpen: false })
  await $.session.start(start)
  await clock.settle()
  expect(r.opened).toEqual([])
  expect(r.asked.some(a => a.startsWith('status'))).toBe(false)
})

// The desktop app starts a session ahead, in an empty folder of its own, and
// moves it to the project at the first message. The session starts only once.
test('it opens by itself once a session started ahead is given its repo', async ($, on) => {
  const { r, clock } = repo(on, { cwd: '/notes' })
  await $.session.start({ ...start, cwd: '/notes' })
  await clock.settle()
  await clock.advance(60_000)
  expect(r.opened).toEqual([])
  // Waiting is cheap: the same folder is seldom asked about again.
  expect(r.asked.length).toBeLessThan(8)

  r.cwd = '/code/app'
  await clock.advance(1_000)
  expect(r.opened).toEqual(['commit-graph'])
})

test('it opens by itself when the folder becomes a repo', async ($, on) => {
  const { r, clock } = repo(on, { root: null })
  await $.session.start(start)
  await clock.settle()
  expect(r.opened).toEqual([])
  r.root = '/code/app'
  await clock.advance(10_000)
  expect(r.opened).toEqual(['commit-graph'])
})

test('set not to, it stays closed in a session started ahead too', async ($, on) => {
  const { r, clock } = repo(on, { cwd: '/notes' })
  r.stored.set('settings', { autoOpen: false })
  await $.session.start({ ...start, cwd: '/notes' })
  await clock.settle()
  r.cwd = '/code/app'
  await clock.advance(20_000)
  expect(r.opened).toEqual([])
  // Closed, it reads nothing of the repo: only whether there is one, for the button.
  expect(r.asked.every(a => a.startsWith('rev-parse'))).toBe(true)
  expect(r.asked.length).toBeLessThan(4)
})

test('a button under the text box opens the pane, and closes it when it is there', async ($, on) => {
  const { r, clock } = repo(on)
  r.stored.set('settings', { autoOpen: false })
  await $.session.start(start)
  await clock.settle()
  const strip = await $.ui.mount(STRIP)
  await strip.press({ key: 'toggle' })
  expect(r.opened).toEqual(['commit-graph'])
  await strip.press({ key: 'toggle' })
  expect(r.opened).toEqual([])
  // Closed by the person: it stays so.
  await clock.advance(20_000)
  expect(r.opened).toEqual([])
  await strip.unmount()
})

test('the button is there only in a repo, and follows the session into one', async ($, on) => {
  const { r, clock } = repo(on, { cwd: '/notes' })
  await $.session.start({ ...start, cwd: '/notes' })
  await clock.settle()
  const strip = await $.ui.mount(STRIP)
  expect(await strip.find({ key: 'toggle' })).toBeUndefined()
  r.cwd = '/code/app'
  await clock.advance(1_000)
  expect(await strip.find({ key: 'toggle' })).toBeDefined()
  r.cwd = '/notes'
  await clock.advance(4_000)
  expect(await strip.find({ key: 'toggle' })).toBeUndefined()
  await strip.unmount()
})

test('the button goes when set to, and then a closed pane asks git nothing', async ($, on) => {
  const { r, clock } = repo(on)
  r.stored.set('settings', { autoOpen: false, promptButton: false })
  await $.session.start(start)
  await clock.settle()
  await clock.advance(20_000)
  const strip = await $.ui.mount(STRIP)
  expect(await strip.find({ key: 'toggle' })).toBeUndefined()
  expect(r.asked).toEqual([])
  await strip.unmount()
})

test('the button leaves the labels the app shows beside it', async ($, on) => {
  const { clock } = repo(on)
  on('ui.render', { component: 'SessionMode' }, ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>{e.props.modes.join(' & ')}</Text>
  })
  await $.session.start(start)
  await clock.settle()
  const strip = await $.ui.mount({ ...STRIP, props: { modes: ['focus'] } })
  expect(await strip.find({ key: 'toggle' })).toBeDefined()
  expect(await strip.find({ text: 'focus' })).toBeDefined()
  await strip.unmount()
})

test('branches are a list in the pane, which a commit landing does not close', async ($, on) => {
  const branches = ['main', ...Array.from({ length: 40 }, (_, n) => `feat/${n}`), 'origin/fix/x']
  const { r, clock, line } = repo(on, { branches })
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(PANE)
  await ui.press({ key: 'branches' })
  // The app rebuilds an open Select at every redraw, back at its top.
  expect(await ui.find({ type: 'Select' })).toBeUndefined()
  expect(await ui.find({ key: 'branch:refs/heads/feat/39' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: 'HEAD' })).toBeDefined()

  r.log.unshift(line(4, 'fourth'))
  r.status = `# branch.oid ${hashOf(4)}\0# branch.head main\0`
  await clock.advance(2_000)
  expect(await ui.find({ key: 'branch:refs/heads/feat/39' })).toBeDefined()

  await ui.input({ key: 'narrow', text: 'FIX', kind: 'change' })
  expect(await ui.find({ key: 'branch:refs/heads/feat/39' })).toBeUndefined()
  await ui.press({ key: 'branch:refs/remotes/origin/fix/x' })
  expect(r.asked.findLast(a => a.startsWith('log'))).toContain('refs/remotes/origin/fix/x')
  expect(await ui.find({ key: rowKey(HEAD) })).toBeDefined()

  await ui.press({ key: 'branches' })
  await ui.press({ key: 'branch:head' })
  expect(r.asked.findLast(a => a.startsWith('log'))).toContain(' HEAD')
  await ui.unmount()
})

// The app takes the pictures out for an instant at each redraw. With a button focused it also lays
// the page out right then, and a page held up by its pictures alone is shorter: the scroll jumps back.
test('the graph and the branch list keep their height without their pictures', async ($, on) => {
  const { clock } = repo(on)
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(PANE)
  const heightOf = async (key: string) => Number((await ui.find({ key }))?.props.minHeight ?? 0) * LINE_PX

  expect(await heightOf('stage')).toBe(3 * ROW_PX.normal)
  await ui.press({ key: rowKey(HEAD) })
  expect(await heightOf('stage')).toBeGreaterThan(3 * ROW_PX.normal)
  // Each row holds its own too: one that sank would pull up those below, and the scroll with them.
  type Drawn = { type: string; props: Record<string, unknown>; children: (Drawn | string)[] }
  const boxes = (e: Drawn | undefined) => (e?.children ?? []).filter((c): c is Drawn => typeof c !== 'string' && c.type === 'Box' && c.props.position !== 'absolute')
  const lots = boxes((await ui.find({ key: 'stage' })) as Drawn | undefined)
  const rows = lots.flatMap(boxes)
  expect(rows.length).toBeGreaterThan(3)
  expect(Math.round(rows.reduce((sum, e) => sum + Number(e.props.minHeight) * LINE_PX, 0))).toBe(await heightOf('stage'))

  const typed = ui.input({ key: 'search', text: 'sec', kind: 'change' })
  await clock.advance(300)
  await typed
  expect(await heightOf('stage')).toBe(ROW_PX.normal)
  await ui.input({ key: 'search', text: '', kind: 'change' })

  await ui.press({ key: 'branches' })
  expect(await heightOf('line:refs/heads/main')).toBe(28)
  await ui.unmount()
})

test('scrolling down adds older commits under the others, which stay, as does what is open', async ($, on) => {
  const { hash, log, status } = historyOf(500)
  const { clock, r } = repo(on, { log, status })
  const moves: string[] = []
  on('ui.scroll', (_, e) => {
    moves.push(e.origin.kind)
    return {}
  })
  await $.session.start(start)
  await clock.settle()
  const logs = () => r.asked.filter(a => a.startsWith('log'))
  const statuses = () => r.asked.filter(a => a.startsWith('status')).length

  const ui = await $.ui.mount(PANE)
  await clock.advance(4_000)
  expect(logs().length).toBe(1)
  expect(logs()[0]).toContain('--max-count=201')
  expect(await ui.find({ type: 'Text', text: /Loading older/ })).toBeDefined()
  await scroll($, ui, 10 * ROW_PX.normal)
  expect(logs().length).toBe(1)

  // Well before the end, and without asking what else moved: that can take long in a big repo.
  const before = statuses()
  await scroll($, ui, 100 * ROW_PX.normal)
  expect(logs().at(-1)).toContain('--max-count=301')
  expect(statuses()).toBe(before)
  await ui.press({ key: rowKey(hash(400)) })
  expect(await ui.find({ key: 'file:src/a.ts' })).toBeDefined()

  await scroll($, ui, 480 * ROW_PX.normal)
  expect(await ui.find({ key: rowKey(hash(1)) })).toBeDefined()
  expect(await ui.find({ key: 'file:src/a.ts' })).toBeDefined()
  expect(Number((await ui.find({ key: 'stage' }))?.props.minHeight) * LINE_PX).toBeGreaterThan(500 * ROW_PX.normal)
  // All are there: nothing older is left to ask for.
  expect(await ui.find({ type: 'Text', text: /Loading older/ })).toBeUndefined()
  const asked = logs().length
  await scroll($, ui, 490 * ROW_PX.normal)
  expect(logs().length).toBe(asked)

  await scroll($, ui, 0)
  expect(await ui.find({ key: rowKey(hash(500)) })).toBeDefined()
  expect(await ui.find({ key: 'older' })).toBeUndefined()
  // Only the person moved the list.
  expect(new Set(moves)).toEqual(new Set(['person']))
  await ui.unmount()
})

test('a press on the branch pill opens HEAD, however far down', async ($, on) => {
  const { hash, log, status } = historyOf(500, 350)
  const { clock } = repo(on, { log, status })
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(PANE)
  expect(await ui.find({ key: rowKey(hash(350)) })).toBeUndefined()
  const pressed = ui.press({ key: 'head' })
  for (let k = 0; k < 40; k++) await clock.advance(30)
  await pressed
  expect(await ui.find({ key: rowKey(hash(350)) })).toBeDefined()
  expect(await ui.find({ key: 'copy' })).toBeDefined()
  await ui.unmount()
})

test('only the graph loads older commits: not the branch list, nor a search', async ($, on) => {
  const { log, status } = historyOf(500)
  const { clock, r } = repo(on, { log, status })
  on('ui.scroll', () => ({}))
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(PANE)
  const isDeeper = () => r.asked.some(a => a.includes('--max-count=301'))

  await ui.press({ key: 'branches' })
  await scroll($, ui, 5_000)
  expect(isDeeper()).toBe(false)
  await ui.press({ key: 'branch:all' })
  await scroll($, ui, 0)

  const typed = ui.input({ key: 'search', text: 'sec', kind: 'change' })
  await clock.advance(300)
  await typed
  await scroll($, ui, 5_000)
  expect(isDeeper()).toBe(false)
  await ui.unmount()
})

test('older commits git fails to give are asked for again once it is back, not at each scroll', async ($, on) => {
  const { log, status } = historyOf(500)
  const { clock, r } = repo(on, { log, status })
  on('ui.scroll', () => ({}))
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(PANE)
  const logs = () => r.asked.filter(a => a.startsWith('log'))

  r.isBroken = true
  for (let k = 0; k < 5; k++) await scroll($, ui, (100 + k) * ROW_PX.normal)
  expect(logs().length).toBe(2)
  expect(await ui.find({ type: 'Text', text: /broken/ })).toBeDefined()
  r.isBroken = false
  await clock.advance(4_000)
  expect(await ui.find({ type: 'Text', text: /broken/ })).toBeUndefined()
  expect(logs().at(-1)).toContain('--max-count=301')
  await ui.unmount()
})

test('of a long history, only the rows near the screen are drawn, and the open one', async ($, on) => {
  const { hash, log, status } = historyOf(3_000)
  const { clock } = repo(on, { log, status })
  on('ui.scroll', () => ({}))
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(PANE)
  await ui.press({ key: rowKey(hash(2_999)) })

  await scroll($, ui, 1_500 * ROW_PX.normal)
  expect(await ui.find({ key: rowKey(hash(1_500)) })).toBeDefined()
  expect(await ui.find({ key: rowKey(hash(1)) })).toBeUndefined()
  expect(await ui.find({ key: rowKey(hash(2_900)) })).toBeUndefined()
  // A scroll can be sent to the open row, wherever it is.
  expect(await ui.find({ key: rowKey(hash(2_999)) })).toBeDefined()
  expect((await ui.findAll({ type: 'Button' })).length).toBeLessThan(200)

  await scroll($, ui, 3_000 * ROW_PX.normal)
  expect(await ui.find({ key: rowKey(hash(1)) })).toBeDefined()
  await ui.unmount()
})

test('there is an end to what is loaded, and it is said', async ($, on) => {
  const { hash, log, status } = historyOf(MOST + 500)
  const { clock, r } = repo(on, { log, status })
  on('ui.scroll', () => ({}))
  r.stored.set('settings', { rowHeight: 'roomy' }) // the tallest: the app limits the height of a Box
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(PANE)
  await ui.press({ key: rowKey(hash(MOST + 490)) })
  await scroll($, ui, MOST * ROW_PX.roomy)
  expect(r.asked.findLast(a => a.startsWith('log'))).toContain(`--max-count=${MOST + 1}`)
  expect(await ui.find({ type: 'Text', text: /5,000 most recent commits/ })).toBeDefined()
  await ui.unmount()
})

test('the repo is the one of the session folder, followed when it changes', async ($, on) => {
  const { r, clock } = repo(on)
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(PANE)
  await ui.press({ key: rowKey(HEAD) })
  expect(await ui.find({ key: 'file:src/a.ts' })).toBeDefined()
  r.cwd = '/code/other'
  await clock.advance(2_000)
  // Another repo: what was open in the last one is not.
  expect(await ui.find({ key: 'file:src/a.ts' })).toBeUndefined()
  expect((await run($)).text).toBe('Opened the commit graph of other.')
  await ui.unmount()
})

test('the header refreshes, remotes included, and offers no other repo', async ($, on) => {
  const { r, clock } = repo(on)
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(PANE)
  expect(await ui.find({ key: 'repo' })).toBeUndefined()
  const logs = () => r.asked.filter(a => a.startsWith('log')).length
  const before = logs()
  await ui.press({ key: 'refresh' })
  expect(r.asked.some(a => a.startsWith('fetch'))).toBe(true)
  // Read again even where nothing seems to have moved: that is what was asked.
  expect(logs()).toBe(before + 1)
  await ui.unmount()
})

test('a refresh drops the branches deleted on the remote, never the local ones', async ($, on) => {
  const { clock } = repo(on, { branches: ['main', 'mine', 'origin/main', 'origin/mine', 'origin/done'], deleted: ['origin/mine', 'origin/done'] })
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(PANE)
  await ui.press({ key: 'branches' })
  await ui.press({ key: 'branch:refs/remotes/origin/done' })
  await ui.press({ key: 'refresh' })
  // The one that was looked at is gone: all of them are shown again.
  expect(await ui.find({ type: 'Text', text: 'All branches' })).toBeDefined()
  await ui.press({ key: 'branches' })
  for (const gone of ['origin/done', 'origin/mine']) expect(await ui.find({ key: `branch:refs/remotes/${gone}` })).toBeUndefined()
  for (const kept of ['heads/main', 'heads/mine', 'remotes/origin/main']) expect(await ui.find({ key: `branch:refs/${kept}` })).toBeDefined()
  await ui.unmount()
})

test('it speaks English, or French when set to, in every session', async ($, on) => {
  const { r, clock } = repo(on)
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(PANE)
  expect(await ui.find({ type: 'Text', text: 'All branches' })).toBeDefined()
  await ui.press({ key: 'settings' })
  await ui.select({ key: 'set:language', value: 'fr' })
  expect(await ui.find({ type: 'Text', text: 'Réglages' })).toBeDefined()
  expect(r.stored.get('settings')).toMatchObject({ language: 'fr' })
  await ui.press({ key: 'close' })
  expect(await ui.find({ type: 'Text', text: 'Toutes les branches' })).toBeDefined()

  // Changed from another session.
  r.stored.set('settings', { language: 'en' })
  await clock.advance(2_000)
  expect(await ui.find({ type: 'Text', text: 'All branches' })).toBeDefined()
  await ui.unmount()
})

test('settings reach git and the drawing, and go back to their defaults', async ($, on) => {
  const { r, clock } = repo(on, { status: `# branch.oid ${HEAD}\0# branch.head main\0? notes.md\0` })
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(PANE)
  await ui.press({ key: 'settings' })
  await ui.press({ key: 'set:remotes' })
  await ui.press({ key: 'set:worktree' })
  await ui.select({ key: 'set:order', value: 'topo' })
  await ui.select({ key: 'set:view', value: 'head' })
  const log = r.asked.findLast(a => a.startsWith('log')) ?? ''
  expect(log).toContain('--topo-order')
  expect(log.includes('--remotes') || log.includes('--branches')).toBe(false)
  await ui.press({ key: 'close' })
  expect(await ui.find({ key: 'row:worktree' })).toBeUndefined()

  await ui.press({ key: 'settings' })
  await ui.press({ key: 'reset' })
  await ui.press({ key: 'close' })
  expect(await ui.find({ key: 'row:worktree' })).toBeDefined()
  expect(r.asked.findLast(a => a.startsWith('log'))).toContain('--remotes')
  await ui.unmount()
})

test('it looks as often as set, and fetches by itself only when set to', async ($, on) => {
  const { r, clock } = repo(on)
  r.stored.set('settings', { refresh: '15' })
  await $.session.start(start)
  await clock.settle()
  const looks = () => r.asked.filter(a => a.startsWith('status')).length
  const fetches = () => r.asked.filter(a => a.startsWith('fetch')).length
  const before = looks()
  await clock.advance(10_000)
  expect(looks()).toBe(before)
  await clock.advance(6_000)
  expect(looks()).toBe(before + 1)
  expect(fetches()).toBe(0)

  r.stored.set('settings', { refresh: '15', autoFetch: '5' })
  await clock.advance(16_000)
  expect(fetches()).toBe(1)
  await clock.advance(4 * 60_000)
  expect(fetches()).toBe(1)
  await clock.advance(80_000)
  expect(fetches()).toBe(2)
})

test('git failing is said, and passes when git is back', async ($, on) => {
  const { r, clock } = repo(on)
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(PANE)
  r.isBroken = true
  await clock.advance(2_000)
  expect(await ui.find({ type: 'Text', text: /broken/ })).toBeDefined()
  // What was read before stays on show meanwhile.
  expect(await ui.find({ type: 'Text', text: 'third' })).toBeDefined()
  r.isBroken = false
  await clock.advance(2_000)
  expect(await ui.find({ type: 'Text', text: /broken/ })).toBeUndefined()
  await ui.unmount()
})

test('minimized, and in a terminal, it draws a short form', async ($, on) => {
  const { clock } = repo(on)
  await $.session.start(start)
  await clock.settle()
  const widget = await $.ui.mount({ ...PANE, props: { ...PANE.props, placement: 'widget' } })
  expect(await widget.find({ type: 'Text', text: 'main' })).toBeDefined()
  expect(await widget.find({ type: 'Button' })).toBeUndefined()
  await widget.unmount()
  const terminal = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await terminal.find({ type: 'Text', text: /desktop app/ })).toBeDefined()
  await terminal.unmount()
})
