import { type Engine, expect, mock, type Mounted, test } from 'claude-code/testing'
import type { On } from 'claude-code'

import type { Snapshot } from '../types'
import { MOST, parseRefs } from './git'
import { LINE_PX } from './parts'
import { branchTop } from './screens'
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

type Repo = { root: string | null; cwd: string; branches: string[]; deleted: string[]; upstreams: Record<string, string>; worktrees: Record<string, string>; oids: Record<string, string>; lost: Record<string, number>; floating: number; onRemote: string | null; refusal: string; stuck: string; onChange: () => Promise<unknown>; state: 'busy' | 'waiting' | 'idle'; platform: 'macos' | 'windows'; copied: string[]; status: string; log: string[]; body: string; files: string[]; asked: string[]; toasts: string[]; opened: string[]; stored: Map<string, unknown>; isBroken: boolean }

/** The engine and git, as this mod sees them: a repo of three commits on `main`. */
function repo(on: On, given: Partial<Repo> = {}) {
  const line = (n: number, subject: string, parent = n > 1 ? hashOf(n - 1) : '') => [hashOf(n), parent, 'Ada', 'ada@x', '100', subject].join('\x1f')
  const r = {
    root: '/code/app',
    cwd: '/code/app',
    branches: ['main'],
    deleted: [],
    upstreams: {},
    worktrees: {},
    oids: {},
    lost: {},
    floating: 0,
    onRemote: HEAD,
    refusal: '',
    stuck: '',
    onChange: async () => undefined,
    state: 'idle',
    platform: 'macos',
    copied: [],
    status: `# branch.oid ${HEAD}\0# branch.head main\0`,
    log: [line(3, 'third'), line(2, 'second'), line(1, 'first')],
    body: 'Why it was done.',
    files: ['src/a.ts'],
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
  on('session.info', () => ({ value: { platform: r.platform, state: { status: r.state } } as never }))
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
  on('process.run', async (_, e) => {
    if (e.argv[0] === 'open') {
      r.asked.push(e.argv.join(' '))
      return { value: { exitCode: 0, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
    }
    const args = e.argv.slice(4)
    r.asked.push(args.join(' '))
    const out = (stdout: string, exitCode = 0) => ({ value: { exitCode, stdout, stderr: exitCode ? 'fatal: broken' : '', isStdoutTruncated: false, isStderrTruncated: false } })
    const fullOf = (b: string) => `refs/${b.includes('origin/') ? 'remotes' : 'heads'}/${b}`
    const root = e.init?.cwd === '/code/other' ? '/code/other' : e.init?.cwd === '/notes' ? null : r.root
    if (args[0] === 'rev-parse' && args[1] === '--verify') {
      const name = r.branches.find(b => fullOf(b) === args[3])
      return name ? out(`${r.oids[name] ?? HEAD}\n`) : out('', 1)
    }
    if (args[0] === 'rev-parse') return !root ? out('', 128) : args[1] === '--show-toplevel' ? out(`${root}\n`) : out(`${root}/.git\n`)
    if (args[0] === 'fetch') {
      // As git does: a branch gone from the remote stays here until pruned.
      if (args.includes('--prune')) r.branches = r.branches.filter(b => !r.deleted.includes(b))
      return out('')
    }
    if (args[0] === 'remote') return out(args[1] === 'get-url' ? 'git@github.com:me/app.git\n' : 'origin\n')
    if (args[0] === 'rev-list') {
      if (args[2] === 'HEAD') return out(`${r.floating}\n`)
      const name = r.branches.find(b => fullOf(b) === args[2]) ?? ''
      // Its copy on the remote holds them too, where it is not left out.
      const isHeld = r.branches.includes(`origin/${name}`) && !args.includes(`--exclude=origin/${name}`)
      return out(`${isHeld ? 0 : (r.lost[name] ?? 0)}\n`)
    }
    if (args[0] === 'ls-remote') return r.onRemote === null ? out('', 128) : out(r.onRemote && `${r.onRemote}\t${args[3]}\n`)
    if (args[0] === 'check-ref-format') return / |^-/.test(args[2] ?? '') ? out('', 128) : out(`${args[2]}\n`)
    if (['branch', 'switch', 'push'].includes(args[0] ?? '')) {
      if (r.refusal) return { value: { exitCode: 1, stdout: '', stderr: r.refusal, isStdoutTruncated: false, isStderrTruncated: false } }
      await r.onChange()
      if (args[2] === r.stuck) return { value: { exitCode: 1, stdout: '', stderr: `error: cannot delete branch '${r.stuck}'\n`, isStdoutTruncated: false, isStderrTruncated: false } }
      if (args[1] === '-D') r.branches = r.branches.filter(b => b !== args[2])
      if (args[1] === '-m') r.branches = r.branches.map(b => (b === args[2] ? (args[3] ?? b) : b))
      if (args[1] === '--track' || args[1] === '--no-track') r.branches.push(args[2] ?? '')
      if (args[0] === 'push') {
        const [oid = '', to = ''] = (args[4] ?? '').split(':')
        const name = to.replace('refs/heads/', 'origin/')
        r.branches = oid ? [...r.branches, name] : r.branches.filter(b => b !== name)
      }
      return out('')
    }
    if (args[0] === 'status') return out(r.status, r.isBroken ? 128 : 0)
    if (args.some(a => a.startsWith('--author='))) return out('')
    if (args[0] === 'for-each-ref') {
      const origin = r.branches.includes('origin/main') ? [`${HEAD}\x1f\x1frefs/remotes/origin/HEAD\x1frefs/remotes/origin/main\x1f\x1f\n`] : []
      return out([...origin, ...r.branches.map(b => `${[r.oids[b] ?? HEAD, '', fullOf(b), '', r.upstreams[b] ?? '', r.worktrees[b] ?? '', r.upstreams[b] ? 'origin' : '', (r.upstreams[b] ?? '').replace('refs/remotes/origin/', 'refs/heads/')].join('\x1f')}\n`)].join(''))
    }
    if (args[0] === 'log') {
      if (r.isBroken) return out('', 128)
      const numberOf = (name: string, none: number) => Number(args.find(a => a.startsWith(name))?.slice(name.length) ?? none)
      const from = numberOf('--skip=', 0)
      const listed = r.log.slice(from, from + numberOf('--max-count=', Infinity))
      return out(listed.filter(l => !args.some(a => a.startsWith('--grep=')) || l.includes('second')).join('\n'))
    }
    if (args[0] === 'show') return out(`Ada\x1f${r.body}\n`)
    if (args[0] === 'diff-tree' && args.includes('--name-status')) return out(r.files.map(f => `M\0${f}\0`).join(''))
    if (args[0] === 'diff-tree' && args.includes('--numstat')) return out(r.files.map(f => `2\t1\t${f}\0`).join(''))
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

type Drawn = { type: string; props: Record<string, unknown>; children: (Drawn | string)[] }

/** The height of what is drawn in the graph, by its rows, and the one it says it has. */
async function heights(ui: Mounted<'desktop', 'Pane'>): Promise<{ drawn: number; said: number }> {
  const boxes = (e: Drawn | undefined) => (e?.children ?? []).filter((c): c is Drawn => typeof c !== 'string' && c.type === 'Box' && c.props.position !== 'absolute')
  const px = (e: Drawn | undefined) => Number(e?.props.minHeight ?? 0) * LINE_PX
  const all = (await ui.find({ key: 'stage' })) as Drawn | undefined
  const drawn = boxes(all).reduce((sum, lot) => sum + (px(lot) || boxes(lot).reduce((n, row) => n + px(row), 0)), 0)
  return { drawn: Math.round(drawn), said: Math.round(px(all)) }
}

test('an open commit tells in full what its row cuts: the subject, and the names of its branches', async ($, on) => {
  const subject = 'feat(logs)!: one logging system, with a level for each source and a format for each place it is read'
  const branch = 'chore/a-branch-with-a-name-as-long-as-people-write-them'
  const { clock } = repo(on, { log: [[HEAD, '', 'Ada', 'ada@x', '100', subject].join('\x1f')], branches: ['main', branch] })
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(PANE)
  const texts = async () => ((await ui.findAll({ type: 'Text' })) as Drawn[]).map(e => e.children.join(''))
  expect(await texts()).not.toContain(branch)
  await ui.press({ key: rowKey(HEAD) })
  const title = ((await ui.findAll({ type: 'Text' })) as Drawn[]).filter(e => e.props.size === 'body').map(e => e.children.join(''))
  expect(title.length).toBeGreaterThan(1)
  expect(title.join(' ')).toBe(subject)
  expect(await texts()).toContain(branch)
  await ui.unmount()
})

test('a long message shows its start, then all of it, then its start again', async ($, on) => {
  const { clock } = repo(on, { body: Array.from({ length: 20 }, (_, n) => `- item ${n}`).join('\n') })
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(PANE)
  await ui.press({ key: rowKey(HEAD) })
  const item = (n: number) => ui.find({ type: 'Text', text: `• item ${n}` })
  expect(await item(0)).toBeDefined()
  expect(await item(19)).toBeUndefined()
  await ui.press({ key: 'fold:message' })
  expect(await item(19)).toBeDefined()
  await ui.press({ key: 'fold:message' })
  expect(await item(19)).toBeUndefined()
  // Another commit starts folded.
  await ui.press({ key: 'fold:message' })
  await ui.press({ key: rowKey(hashOf(2)) })
  await ui.press({ key: rowKey(HEAD) })
  expect(await item(19)).toBeUndefined()
  await ui.unmount()
})

test('many files are listed by folder, and a folder can be put away', async ($, on) => {
  const files = ['README.md', ...[1, 2, 3].map(n => `src/deep/f${n}.ts`), ...[1, 2, 3].map(n => `docs/d${n}.md`)]
  const { clock } = repo(on, { files })
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(PANE)
  await ui.press({ key: rowKey(HEAD) })
  const keys = async () => ((await ui.findAll({ type: 'Button' })) as Drawn[]).map(e => String(e.props.key)).filter(key => /^(file|folder):/.test(key))
  expect(await keys()).toEqual(['file:README.md', 'folder:docs', 'file:docs/d1.md', 'file:docs/d2.md', 'file:docs/d3.md', 'folder:src/deep', 'file:src/deep/f1.ts', 'file:src/deep/f2.ts', 'file:src/deep/f3.ts'])
  await ui.press({ key: 'folder:docs' })
  expect(await keys()).toEqual(['file:README.md', 'folder:docs', 'folder:src/deep', 'file:src/deep/f1.ts', 'file:src/deep/f2.ts', 'file:src/deep/f3.ts'])
  const { drawn, said } = await heights(ui)
  expect(drawn).toBe(said)
  await ui.press({ key: 'folder:docs' })
  expect((await keys()).length).toBe(9)
  await ui.unmount()
})

/** The app draws nothing past these: the characters of a drawing, its own marks included, and the lines a Box is high. */
const MOST_CHARS = 262_144
const MOST_LINES = 10_000

test('a commit of thousands of files opens in one drawing, at any place in it and on any screen', async ($, on) => {
  const files = Array.from({ length: 3_000 }, (_, n) => `services/billing/src/main/java/com/example/company/billing/internal/${Math.floor(n / 50)}/AbstractInvoiceReconciliationServiceFactory${n}.java`)
  const { r, clock } = repo(on, { files, branches: ['main', ...Array.from({ length: 300 }, (_, n) => `release/@acme/package-${n}@3.12.0`)] })
  on('ui.scroll', () => ({}))
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(PANE)
  await ui.press({ key: rowKey(HEAD) })
  const count = async () => (await ui.findAll({ type: 'Button' })).filter(e => String(e.props.key).startsWith('file:')).length
  expect(await count()).toBeLessThan(35)
  await ui.press({ key: 'fold:files' })
  for (const bodyRows of [40, 75, 105, 130]) {
    for (const bodyColumns of [40, 60, 200]) {
      for (const offset of [0, 400, 1_000]) {
        await ui.redraw({ ...PANE.props, bodyColumns, scroll: { offset, bodyRows } })
        expect(JSON.stringify(await ui.drawn()).length).toBeLessThan(MOST_CHARS)
        expect(await count()).toBeGreaterThan(20)
        const { drawn, said } = await heights(ui)
        expect(drawn).toBe(said)
      }
    }
  }
  expect(r.toasts).toEqual([])
  await ui.unmount()
})

test('the longest history with the tallest commit open stays under what the app takes', async ($, on) => {
  const { hash, log, status } = historyOf(MOST)
  const [first = '', ...others] = log
  const { clock } = repo(on, {
    log: [first.replace(/number.*/, 'a subject that never ends '.repeat(100)), ...others],
    status,
    files: Array.from({ length: 3_000 }, (_, n) => `src/${Math.floor(n / 50)}/${n}.ts`),
    body: 'a line\n\n'.repeat(3_000),
    branches: ['main', ...Array.from({ length: 300 }, (_, n) => `release/@acme/package-${n}@3.12.0`)],
    oids: { main: hash(MOST) },
    stored: new Map([['settings', { rowHeight: 'roomy' }]]),
  })
  on('ui.scroll', () => ({}))
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(PANE)
  for (let page = 0; page < 10; page++) {
    await scroll($, ui, MOST * ROW_PX.roomy)
    await clock.settle()
  }
  await scroll($, ui, 0)
  await ui.press({ key: rowKey(hash(MOST)) })
  const before = (await heights(ui)).said
  expect(before).toBeGreaterThan(MOST * ROW_PX.roomy)
  await ui.press({ key: 'fold:message' })
  await ui.redraw({ ...PANE.props, scroll: { offset: 300, bodyRows: 40 } })
  await ui.press({ key: 'fold:files' })
  const { said } = await heights(ui)
  expect(said).toBeGreaterThan(before + 20_000)
  expect(said / LINE_PX).toBeLessThan(MOST_LINES)
  expect(await ui.find({ type: 'Text', text: /more file/ })).toBeUndefined() // far below: it is not drawn
  await ui.unmount()
})

test('what closes above what was pressed never leaves the pane somewhere else', async ($, on) => {
  const { hash, log, status } = historyOf(150)
  const { clock } = repo(on, { log, status, files: Array.from({ length: 300 }, (_, n) => `src/${n}.ts`) })
  on('ui.scroll', () => ({}))
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(PANE)
  /** Whether the pane was moved: it waits for the app to draw first, where all else is done at once. */
  const isMovedBy = async (key: string) => {
    let isDone = false
    const pressed = ui.press({ key }).then(() => (isDone = true))
    await clock.settle()
    const isWaiting = !isDone
    for (let k = 0; k < 40; k++) await clock.advance(30)
    await pressed
    return isWaiting
  }
  expect(await isMovedBy(rowKey(hash(150)))).toBe(false)
  expect(await isMovedBy('fold:files')).toBe(false)
  await scroll($, ui, 6_300)
  expect(await isMovedBy('fold:files')).toBe(true)

  // Nor does another commit, opened from under a long one.
  await scroll($, ui, 0)
  await isMovedBy('fold:files')
  await scroll($, ui, 6_300)
  expect(await isMovedBy(rowKey(hash(149)))).toBe(true)
  expect(await ui.find({ key: 'copy' })).toBeDefined()
  // One above it stays where it is.
  await scroll($, ui, 0)
  expect(await isMovedBy(rowKey(hash(150)))).toBe(false)
  await ui.unmount()
})

test('scrolling through what is open asks for no older commit', async ($, on) => {
  const { hash, log, status } = historyOf(900)
  const { r, clock } = repo(on, { log, status, files: Array.from({ length: 900 }, (_, n) => `src/${n}.ts`) })
  on('ui.scroll', () => ({}))
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(PANE)
  await ui.press({ key: rowKey(hash(900)) })
  await ui.press({ key: 'fold:files' })
  await scroll($, ui, 15_000)
  expect(r.asked.filter(a => a.startsWith('log')).length).toBe(1)
  await scroll($, ui, 900 * 22 + 180 * ROW_PX.normal)
  expect(r.asked.filter(a => a.startsWith('log')).length).toBeGreaterThan(1)
  await ui.unmount()
})

test('with the branches open, a press on what is under them only closes them', async ($, on) => {
  const { clock } = repo(on, { files: Array.from({ length: 60 }, (_, n) => `src/${n}.ts`) })
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(PANE)
  await ui.press({ key: rowKey(HEAD) })
  await ui.press({ key: 'branches' })
  await ui.press({ key: 'fold:files' })
  expect(await ui.find({ key: 'line:refs/heads/main' })).toBeUndefined()
  expect(await ui.find({ key: 'file:src/59.ts' })).toBeUndefined()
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
  expect(r.asked).toEqual([])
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
  const { drawn, said } = await heights(ui)
  expect(drawn).toBe(said)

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

/** The branch list, open on a repo with these branches. */
async function branchPane($: Engine, on: On, given: Partial<Repo>) {
  const { r, clock } = repo(on, given)
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(PANE)
  await ui.press({ key: 'branches' })
  const acts = async () =>
    (await ui.findAll({ type: 'Button' })).map(b => String(b.props.key)).filter(key => key.startsWith('act:')).map(key => key.slice(4))
  /** Answers a question once it could be read. */
  const answer = async (key: string) => {
    await clock.advance(500)
    await ui.press({ key: `act:${key}` })
  }
  /** The commands that changed the repo. */
  const changes = () => r.asked.filter(a => /^(branch|switch|push)\b/.test(a))
  const says = async (text: RegExp) => (await ui.find({ type: 'Text', text })) !== undefined
  return { r, clock, ui, acts, answer, changes, says }
}

test('the actions of a branch open in a menu, one at a time', async ($, on) => {
  const { r, ui, acts, clock } = await branchPane($, on, { branches: ['main', 'feat/x', 'feat/y'] })
  expect(await acts()).toEqual([])
  await ui.press({ key: 'menu:refs/heads/feat/x' })
  expect(await acts()).toEqual(['switch', 'create', 'rename', 'copy', 'delete'])
  await ui.press({ key: 'act:copy' })
  expect(r.copied).toEqual(['feat/x'])
  expect(await acts()).toEqual([])
  await ui.press({ key: 'menu:refs/heads/feat/x' })
  await ui.press({ key: 'menu:refs/heads/feat/y' })
  expect((await acts()).length).toBe(5)
  // Deleted from a terminal meanwhile: what was open on it goes too.
  r.branches = ['main', 'feat/x']
  await clock.advance(2_000)
  expect(await acts()).toEqual([])
  await ui.press({ key: 'menu:refs/heads/feat/x' })
  await ui.press({ key: 'menu:refs/heads/feat/x' })
  expect(await acts()).toEqual([])
  await ui.unmount()
})

test('the menu of a branch lies over the list, on the side with room, and moves no row', async ($, on) => {
  const names = Array.from({ length: 30 }, (_, n) => `b${String(n).padStart(2, '0')}`)
  const { ui } = await branchPane($, on, { branches: ['main', ...names] })
  const rowsOf = async () => (await ui.findAll({ type: 'Box' })).filter(b => String(b.props.key).startsWith('line:')).map(b => [b.props.key, b.props.minHeight])
  const px = (lines: unknown) => Math.round(Number(lines) * LINE_PX)
  const before = await rowsOf()
  await ui.press({ key: 'menu:refs/heads/b02' })
  const under = await ui.find({ key: 'menu' })
  expect(under?.props.position).toBe('absolute')
  // All branches, HEAD, a gap and a title stand over the first row; the menu comes right under the third.
  expect(px(under?.props.top)).toBe(2 * 28 + 8 + 24 + 3 * 28)
  expect(await rowsOf()).toEqual(before)
  await ui.press({ key: 'menu:refs/heads/b20' })
  const over = await ui.find({ key: 'menu' })
  expect(over?.props.top).toBeUndefined()
  // From the foot of the list: the gap, `main`, then the rows from b20 on.
  expect(px(over?.props.bottom)).toBe(8 + 28 + 10 * 28)
  await ui.press({ key: 'act:rename' })
  expect((await ui.find({ key: 'menu' }))?.props.bottom).toBe(over?.props.bottom)
  await ui.unmount()
})

test('the branches open over the graph, and a press beside them closes what is open', async ($, on) => {
  const { ui, clock, acts } = await branchPane($, on, { branches: ['main', 'feat/x', 'origin/main'], upstreams: { 'feat/x': 'refs/remotes/origin/feat/x' } })
  const keys = (await ui.findAll({ type: 'Button' })).map(b => String(b.props.key))
  // What is said of deleted branches comes first, before all there is to choose.
  expect(keys.indexOf('act:clean')).toBeLessThan(keys.indexOf('branch:all'))
  expect(keys).toContain(rowKey(HEAD))
  expect((await ui.findAll({ type: 'Svg' })).filter(svg => svg.props.alt === 'Deleted on the remote').length).toBe(1)
  await ui.press({ key: 'menu:refs/heads/feat/x' })
  await ui.press({ key: 'branch:refs/heads/main' })
  expect(await acts()).toEqual(['clean'])
  expect(await ui.find({ key: 'narrow' })).toBeDefined()
  await ui.press({ key: rowKey(HEAD) })
  expect(await ui.find({ key: 'narrow' })).toBeUndefined()
  expect(await ui.find({ key: 'act:clean' })).toBeUndefined()
  // It only closed them: the commit is not open.
  expect(await ui.find({ key: 'copy' })).toBeUndefined()
  // Typed with the branches open, a search shows what it finds.
  await ui.press({ key: 'branches' })
  await ui.input({ key: 'search', text: 'first', kind: 'change' })
  expect(await ui.find({ key: 'narrow' })).toBeUndefined()
  await clock.advance(250)
  await ui.unmount()
})

test('the clean up asks on its own line: the buttons take the place of the button', async ($, on) => {
  const { ui, answer, says } = await branchPane($, on, {
    branches: ['main', 'a', 'b', 'c', 'origin/main'],
    upstreams: Object.fromEntries(['a', 'b', 'c'].map(name => [name, `refs/remotes/origin/${name}`])),
    lost: { b: 3 },
  })
  type Node = { type: string; props: Record<string, unknown>; children?: unknown[] }
  const inside = (node: unknown): Node[] => (node && typeof node === 'object' ? [node as Node, ...((node as Node).children ?? []).flatMap(inside)] : [])
  /** The row that holds the sentence and its buttons: it never wraps, and the buttons end it. */
  const line = async (key: string) => {
    const row = inside(await ui.drawn()).find(n => n.props.key === `${key}:line`)
    expect(row?.props.flexWrap).toBeUndefined()
    const buttons = inside(row?.children?.at(-1)).filter(n => n.type === 'Button')
    return { buttons: buttons.map(n => String(n.props.key).slice(4)), words: inside(row?.children?.[1]).filter(n => n.type === 'Text').map(n => String(n.children?.[0])) }
  }
  const hasIcons = async (key: string) => {
    const buttons = inside(inside(await ui.drawn()).find(n => n.props.key === `${key}:line`)).filter(n => n.type === 'Button')
    return buttons.every(b => inside(b).some(n => n.type === 'Svg'))
  }
  expect((await line('gone')).buttons).toEqual(['clean'])
  await ui.press({ key: 'act:clean' })
  const asked = await line('gone')
  expect(asked.buttons).toEqual(['yes', 'cancel'])
  // The names have a line of their own, so however long, they move no button.
  expect(asked.words).toEqual(['Delete here too?'])
  expect(await says(/^a, b, c$/)).toBe(true)
  await answer('yes')
  const again = await line('gone')
  expect(again.buttons).toEqual(['anyway', 'cancel'])
  expect(again.words).toEqual(['Delete anyway?'])
  // Too narrow for two words beside the sentence: the same buttons, as icons.
  expect(await hasIcons('gone')).toBe(false)
  await ui.redraw({ ...PANE.props, bodyColumns: 34 })
  expect((await line('gone')).buttons).toEqual(['anyway', 'cancel'])
  expect(await hasIcons('gone')).toBe(true)
  await answer('anyway')
  expect((await line('deleted')).buttons).toEqual(['restore', 'forget'])
  expect(await hasIcons('deleted')).toBe(true)
  await ui.unmount()
})

test('a branch goes after one yes, and its hash is told', async ($, on) => {
  const { ui, acts, answer, changes, says } = await branchPane($, on, { branches: ['main', 'feat/x'], oids: { 'feat/x': hashOf(2) } })
  await ui.press({ key: 'menu:refs/heads/feat/x' })
  await ui.press({ key: 'act:delete' })
  expect(await acts()).toEqual(['yes', 'cancel'])
  expect(changes()).toEqual([])
  await answer('yes')
  expect(changes()).toEqual(['branch -D feat/x'])
  expect(await ui.find({ key: 'branch:refs/heads/feat/x' })).toBeUndefined()
  // It can be made again, for as long as that is not waved away.
  expect(await says(new RegExp(hashOf(2).slice(0, 7)))).toBe(true)
  expect(await acts()).toEqual(['restore', 'forget'])
  await ui.press({ key: 'act:restore' })
  expect(changes().at(-1)).toBe(`branch --no-track feat/x ${hashOf(2)}`)
  expect(await ui.find({ key: 'branch:refs/heads/feat/x' })).toBeDefined()
  expect(await acts()).toEqual([])
  await ui.unmount()
})

test('commits that nothing else holds take a second yes, and a double click is none', async ($, on) => {
  const { ui, acts, answer, changes, says } = await branchPane($, on, { branches: ['main', 'feat/x'], lost: { 'feat/x': 2 } })
  await ui.press({ key: 'menu:refs/heads/feat/x' })
  await ui.press({ key: 'act:delete' })
  await ui.press({ key: 'act:yes' })
  expect(await says(/^Delete feat/)).toBe(true)
  await answer('yes')
  expect(await says(/2 commits/)).toBe(true)
  await ui.press({ key: 'act:anyway' })
  expect(changes()).toEqual([])
  expect(await acts()).toEqual(['anyway', 'cancel'])
  await ui.press({ key: 'act:cancel' })
  expect((await acts()).length).toBe(5)
  await ui.press({ key: 'act:delete' })
  await answer('yes')
  await answer('anyway')
  expect(changes()).toEqual(['branch -D feat/x'])
  await ui.unmount()
})

test('a branch that moved since the question stays', async ($, on) => {
  const { r, ui, clock, answer, changes, says } = await branchPane($, on, { branches: ['main', 'feat/x', 'origin/feat/z'] })
  for (const full of ['refs/heads/feat/x', 'refs/remotes/origin/feat/z']) {
    r.oids = {}
    await clock.advance(2_000)
    await ui.press({ key: `menu:${full}` })
    await ui.press({ key: 'act:delete' })
    r.oids = { 'feat/x': hashOf(1), 'origin/feat/z': hashOf(1) }
    await answer('yes')
    expect(changes()).toEqual([])
    expect(await says(/moved meanwhile/)).toBe(true)
  }
  await ui.unmount()
})

test('the branch in use, here or in another worktree, is neither deleted nor switched to', async ($, on) => {
  const { ui, acts, says } = await branchPane($, on, { branches: ['main', 'side'], worktrees: { main: '/code/app', side: '/code/side' } })
  await ui.press({ key: 'menu:refs/heads/main' })
  expect(await acts()).toEqual(['create', 'rename', 'copy'])
  await ui.press({ key: 'menu:refs/heads/side' })
  expect(await acts()).toEqual(['create', 'rename', 'copy'])
  expect(await says(/\/code\/side/)).toBe(true)
  await ui.unmount()
})

test('a switch waits until Claude is done, and git says why it refuses', async ($, on) => {
  const { r, ui, changes, says } = await branchPane($, on, { branches: ['main', 'feat/x'], state: 'busy' })
  await ui.press({ key: 'menu:refs/heads/feat/x' })
  await ui.press({ key: 'act:switch' })
  r.state = 'waiting'
  await ui.press({ key: 'act:switch' })
  expect(changes()).toEqual([])
  expect(await says(/Claude is working/)).toBe(true)
  r.state = 'idle'
  r.refusal = 'error: Your local changes to the following files would be overwritten by checkout:\n\ta.ts\nAborting\n'
  await ui.press({ key: 'act:switch' })
  expect(await says(/overwritten by checkout: a\.ts/)).toBe(true)
  r.refusal = ''
  await ui.press({ key: 'act:switch' })
  expect(changes().at(-1)).toBe('switch --no-guess feat/x')
  await ui.unmount()
})

test('a new name that git refuses, or that is taken, stays in the field', async ($, on) => {
  const { ui, acts, changes, says } = await branchPane($, on, { branches: ['main', 'feat/x'] })
  await ui.press({ key: 'menu:refs/heads/feat/x' })
  await ui.press({ key: 'act:create' })
  await ui.input({ key: 'act:name', text: 'two words', kind: 'submit' })
  expect(await says(/does not accept/)).toBe(true)
  expect((await ui.find({ key: 'act:name' }))?.props.value).toBe('two words')
  await ui.input({ key: 'act:name', text: 'main', kind: 'submit' })
  expect(await says(/already/)).toBe(true)
  expect(changes()).toEqual([])
  await ui.input({ key: 'act:name', text: ' feat/new ', kind: 'submit' })
  expect(changes()).toEqual(['branch --no-track feat/new refs/heads/feat/x'])
  // Its own actions come up: switching to it is one press away.
  expect(await acts()).toContain('switch')
  await ui.unmount()
})

test('a renamed branch stays the one shown', async ($, on) => {
  const { r, ui, changes } = await branchPane($, on, { branches: ['main', 'feat/x'], upstreams: { 'feat/x': 'refs/remotes/origin/feat/x' } })
  await ui.press({ key: 'branch:refs/heads/feat/x' })
  await ui.press({ key: 'branches' })
  await ui.press({ key: 'menu:refs/heads/feat/x' })
  await ui.press({ key: 'act:rename' })
  expect((await ui.find({ key: 'act:name' }))?.props.value).toBe('feat/x')
  await ui.input({ key: 'act:name', text: 'feat/y', kind: 'submit' })
  expect(changes()).toEqual(['branch -m feat/x feat/y'])
  expect(r.asked.findLast(a => a.startsWith('log'))).toContain('refs/heads/feat/y')
  await ui.unmount()
})

test('a remote branch: brought here, or deleted for everyone', async ($, on) => {
  const { r, ui, acts, answer, changes, says } = await branchPane($, on, { branches: ['main', 'x', 'origin/main', 'origin/feat/x', 'origin/feat/y'] })
  await ui.press({ key: 'menu:refs/remotes/origin/main' })
  expect(await acts()).toEqual(['create', 'copy']) // here already, and the one its remote starts on
  await ui.press({ key: 'menu:refs/remotes/origin/feat/x' })
  expect(await acts()).toEqual(['track', 'create', 'copy', 'delete'])
  await ui.press({ key: 'act:track' })
  expect(changes()).toEqual(['branch --track feat/x refs/remotes/origin/feat/x'])
  await ui.press({ key: 'menu:refs/remotes/origin/feat/y' })
  await ui.press({ key: 'act:delete' })
  expect(await says(/everyone/)).toBe(true)
  r.refusal = 'To github.com:me/app.git\n ! [rejected] (delete) -> feat/y (stale info)\nerror: failed to push\n'
  await answer('yes')
  expect(await says(/changed on the remote/)).toBe(true)
  await ui.press({ key: 'act:delete' })
  r.refusal = 'remote: error: GH006: Protected branch update failed for refs/heads/feat/y.\n ! [remote rejected] feat/y (protected)\n'
  await answer('yes')
  expect(await says(/Protected branch/)).toBe(true)
  r.refusal = ''
  await ui.press({ key: 'act:delete' })
  await answer('yes')
  // The person's own settings could make any push send tags along.
  expect(changes().at(-1)).toBe(`push --no-follow-tags --force-with-lease=refs/heads/feat/y:${HEAD} origin :refs/heads/feat/y`)
  expect(await ui.find({ key: 'branch:refs/remotes/origin/feat/y' })).toBeUndefined()
  await ui.press({ key: 'act:restore' })
  expect(changes().at(-1)).toBe(`push --no-follow-tags --force-with-lease=refs/heads/feat/y: origin ${HEAD}:refs/heads/feat/y`)
  await ui.unmount()
})

test('the branches deleted on the remote go together, but for those in use', async ($, on) => {
  const gone = (names: string[]) => Object.fromEntries(names.map(b => [b, `refs/remotes/origin/${b}`]))
  const { r, ui, acts, answer, changes, says } = await branchPane($, on, {
    branches: ['main', 'a', 'b', 'c', 'side', 'mine', 'origin/other'],
    upstreams: gone(['main', 'a', 'b', 'c', 'side']),
    worktrees: { main: '/code/app', side: '/code/side' },
    lost: { b: 3 },
    stuck: 'a',
  })
  await ui.press({ key: 'act:clean' })
  expect(await says(/a, b, c/)).toBe(true)
  await answer('yes')
  expect(await says(/: b \(3\)/)).toBe(true)
  expect(changes()).toEqual([])
  await answer('anyway')
  // One that git keeps does not hold back the others.
  expect(changes()).toEqual(['branch -D a', 'branch -D b', 'branch -D c'])
  expect(r.branches).toEqual(['main', 'a', 'side', 'mine', 'origin/other'])
  expect(await says(/^a: cannot delete/)).toBe(true)
  r.stuck = ''
  await ui.press({ key: 'act:clean' })
  await answer('yes')
  expect(r.branches).toEqual(['main', 'side', 'mine', 'origin/other'])
  expect(await acts()).toEqual(['restore', 'forget'])
  await ui.press({ key: 'act:forget' })
  expect(await acts()).toEqual([])
  await ui.unmount()
})

test('a copy on the remote counts only once the remote says it is there', async ($, on) => {
  const { r, ui, answer, acts, changes, says } = await branchPane($, on, {
    branches: ['main', 'feat/x', 'origin/feat/x'],
    upstreams: { 'feat/x': 'refs/remotes/origin/feat/x' },
    lost: { 'feat/x': 2 },
    onRemote: '',
  })
  const ask = async () => {
    await ui.press({ key: 'act:delete' })
    await answer('yes')
  }
  await ui.press({ key: 'menu:refs/heads/feat/x' })
  await ask() // deleted there, not refreshed here
  expect(await says(/2 commits/)).toBe(true)
  await ui.press({ key: 'act:cancel' })
  r.onRemote = null
  await ask()
  expect(await says(/could not be reached/)).toBe(true)
  expect(await acts()).toEqual(['anyway', 'cancel'])
  await ui.press({ key: 'act:cancel' })
  expect(changes()).toEqual([])
  r.onRemote = HEAD
  await ask()
  expect(changes()).toEqual(['branch -D feat/x'])
  await ui.unmount()
})

test('commits on no branch are not left behind by a switch', async ($, on) => {
  const { r, ui, changes, says } = await branchPane($, on, { branches: ['main'], status: `# branch.oid ${hashOf(2)}\0# branch.head (detached)\0`, floating: 1 })
  await ui.press({ key: 'menu:refs/heads/main' })
  await ui.press({ key: 'act:switch' })
  expect(changes()).toEqual([])
  expect(await says(new RegExp(hashOf(2).slice(0, 7)))).toBe(true)
  r.floating = 0
  await ui.press({ key: 'act:switch' })
  expect(changes()).toEqual(['switch --no-guess main'])
  await ui.unmount()
})

test('while a change runs there is nothing to press: it can no longer be stopped', async ($, on) => {
  let during: string[] | null = null
  const { r, ui, answer, acts } = await branchPane($, on, { branches: ['main', 'feat/x', 'feat/y'] })
  await ui.press({ key: 'menu:refs/heads/feat/x' })
  await ui.press({ key: 'act:delete' })
  r.onChange = async () => {
    during = await acts()
  }
  await answer('yes')
  expect(during).toEqual([])
  await ui.unmount()
})

test('how far down the list a branch is, as it is filtered', () => {
  const lines = ['refs/heads/a', 'refs/heads/b', 'refs/remotes/origin/a', 'refs/remotes/origin/b'].map(full => [HEAD, '', full].join('\x1f'))
  const s = { branch: { name: 'a' }, branches: parseRefs(lines.join('\n'), 'a').branches } as Snapshot
  const top = (full: string, query = '', isWithRemotes = true) => branchTop(s, query, isWithRemotes, full) ?? NaN
  expect(top('refs/heads/b') - top('refs/heads/a')).toBe(28)
  expect(top('refs/remotes/origin/b')).toBeGreaterThan(top('refs/heads/b') + 28)
  expect(top('refs/heads/b', 'B')).toBeLessThan(top('refs/heads/a'))
  expect(top('refs/remotes/origin/b', '', false)).toBe(NaN)
})

test('as many branches as are listed fit in one drawing', async ($, on) => {
  const names = Array.from({ length: 400 }, (_, n) => `feature/a-rather-long-branch-name-as-people-write-${n}`)
  const oid = (n: number) => String(n).padStart(40, '0')
  const { r, ui } = await branchPane($, on, {
    branches: ['main', ...names, 'origin/main'],
    upstreams: Object.fromEntries(names.map(name => [name, `refs/remotes/origin/${name}`])),
    log: Array.from({ length: 200 }, (_, n) => [n === 0 ? HEAD : oid(n), oid(n + 1), 'Ada Lovelace', 'ada@x', '100', 'a message of about the length that people write'].join('\x1f')),
  })
  await ui.press({ key: 'menu:refs/heads/feature/a-rather-long-branch-name-as-people-write-1' })
  const nameOf = (n: number) => `line:refs/heads/feature/a-rather-long-branch-name-as-people-write-${n}`
  const size = async () => JSON.stringify(await ui.drawn()).length
  expect(await size()).toBeGreaterThan(50_000)
  expect(await size()).toBeLessThan(215_000)
  // In the order of the names, the last one listed is number 232: it comes with the scroll.
  expect(await ui.find({ key: nameOf(0) })).toBeDefined()
  expect(await ui.find({ key: nameOf(232) })).toBeUndefined()
  await ui.redraw({ ...PANE.props, scroll: { offset: 190, bodyRows: 40 } })
  expect(await ui.find({ key: nameOf(232) })).toBeDefined()
  expect(await size()).toBeLessThan(215_000)
  expect(r.toasts).toEqual([])
  await ui.unmount()
})
