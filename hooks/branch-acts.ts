// What the buttons under a branch do, and what is open there.
import type { EngineInterface } from 'claude-code'

import type { BranchInfo, BranchMenu, BranchStep, Snapshot } from '../types'
import { createFrom, deleteLocal, deleteRemote, floating, isName, isStill, lossesOf, remoteOf, rename, restore, switchTo, track } from './branches'
import type { Strings } from './strings'

/** Where the menu stands for all the branches whose remote branch was deleted. */
export const GONE = 'gone'

/** Its buttons may come up right under the pointer: the second click of a double one is no answer. */
const DOUBLE_CLICK_MS = 500
let askedAt = 0
/** One change at a time, and nothing else opens meanwhile. */
let isActing = false

const opened = (of: string, step: BranchStep = 'actions'): BranchMenu => ({ of, step, isUp: false, name: '', targets: [], lost: [], problem: null, isBusy: false })

export const isCurrent = (b: BranchInfo, s: Snapshot): boolean => !b.isRemote && b.name === s.branch.name

/** Git deletes no branch that a worktree stands on. */
export const isFree = (b: BranchInfo, s: Snapshot): boolean => !isCurrent(b, s) && b.worktree === null && !b.isDefault

/** The local branches a clean up would delete. */
export const goneOf = (s: Snapshot): BranchInfo[] => s.branches.filter(b => b.isGone && isFree(b, s))

type Host = {
  t: Strings
  snapshot: () => Promise<Snapshot | null>
  menu: () => Promise<BranchMenu | null>
  setMenu: (next: BranchMenu | null) => Promise<unknown>
  deleted: () => Promise<BranchInfo[]>
  setDeleted: (next: BranchInfo[]) => Promise<unknown>
  refresh: () => Promise<unknown>
  renamed: (from: string, to: string) => Promise<unknown>
  /** Whether the menu has more room over its row than under it. */
  isTight: (of: string) => Promise<boolean>
  /** Scrolls the menu just opened into view. */
  reveal: (of: string) => void
}

export type BranchActs = {
  toggle: (of: string) => Promise<void>
  submit: (text: string) => Promise<void>
  /** Back to the actions of the branch it is open under. */
  toActions: () => Promise<void>
  ask: (step: 'create' | 'rename', b: BranchInfo) => Promise<void>
  askDelete: (of: string, targets: BranchInfo[]) => Promise<void>
  yes: () => Promise<void>
  close: () => Promise<void>
  switchTo: (b: BranchInfo) => Promise<void>
  track: (b: BranchInfo) => Promise<void>
  restore: () => Promise<void>
  forget: () => Promise<void>
}

export function branchActsOf($: EngineInterface, { t, snapshot, menu, setMenu, deleted, setDeleted, refresh, renamed, isTight, reveal }: Host): BranchActs {
  const words = t.branch

  const reasonOf = (error: unknown) => {
    const said = error instanceof Error ? error.message : String(error)
    return said.includes('stale info') ? words.stale : said
  }

  /** Opens something in the list, unless a change is running: its end would close it, or say its problem there. */
  async function open(next: BranchMenu | null): Promise<boolean> {
    if (isActing) $.ui.toast(words.working)
    else await setMenu(next)
    return !isActing
  }

  /** From one step to the next, a menu stays on its side of the row. */
  const wasUp = async (of: string) => {
    const m = await menu()
    return m?.of === of && m.isUp
  }

  /** Runs one change, then reads the repo again. What it returns is what the menu shows next. */
  async function attempt(task: (s: Snapshot, m: BranchMenu) => Promise<BranchMenu | null>, typed = ''): Promise<void> {
    if (isActing) return
    isActing = true
    try {
      const s = await snapshot()
      const m = await menu()
      if (!s || !m) return
      await setMenu({ ...m, problem: null, isBusy: true })
      const next = await task(s, m).catch((error: unknown) => ({ ...m, name: typed, problem: reasonOf(error) }))
      await refresh()
      const now = await menu()
      if (now?.of === m.of) {
        await setMenu(next)
        askedAt = await $.clock.now()
        if (next && next.of !== m.of) reveal(next.of)
      } else if (next?.problem) $.ui.toast(next.problem) // the list was left meanwhile
    } finally {
      isActing = false
    }
  }

  /** Does it to every branch, those that git refuses aside. */
  async function each(targets: BranchInfo[], act: (b: BranchInfo) => Promise<void>) {
    const done: BranchInfo[] = []
    const failed: BranchInfo[] = []
    const problems: string[] = []
    for (const b of targets) {
      try {
        await act(b)
        done.push(b)
      } catch (error) {
        failed.push(b)
        problems.push(targets.length > 1 ? `${b.name}: ${reasonOf(error)}` : reasonOf(error))
      }
    }
    return { done, failed, problem: problems.join('\n') || null }
  }

  return {
    toggle: async of => {
      const isOpen = (await menu())?.of === of
      const isUp = !isOpen && (await isTight(of))
      if ((await open(isOpen ? null : { ...opened(of), isUp })) && !isOpen && !isUp) reveal(of)
    },
    close: async () => {
      await open(null)
    },
    toActions: async () => {
      const m = await menu()
      if (m) await open({ ...opened(m.of), isUp: m.isUp })
    },
    ask: async (step, b) => {
      await open({ ...opened(b.full, step), isUp: await wasUp(b.full), name: step === 'rename' ? b.name : '' })
    },
    askDelete: async (of, targets) => {
      await open({ ...opened(of, 'delete'), isUp: await wasUp(of), targets })
      askedAt = await $.clock.now()
    },

    submit: async text => {
      const name = text.trim()
      await attempt(async (s, m) => {
        const b = s.branches.find(x => x.full === m.of)
        if (!b) return null
        if (m.step === 'rename' && name === b.name) return { ...opened(m.of), isUp: m.isUp }
        if (!(await isName($, s.root, name))) return { ...m, name, problem: words.badName }
        const full = `refs/heads/${name}`
        if (s.branches.some(x => x.full === full)) return { ...m, name, problem: words.taken(name) }
        if (m.step === 'rename') {
          await rename($, s.root, b, name)
          await renamed(b.full, full)
          $.ui.toast(words.renamed(b.name, name))
          return null
        }
        await createFrom($, s.root, name, b)
        $.ui.toast(words.created(name))
        return opened(full)
      }, name)
    },

    yes: async () => {
      if ((await $.clock.now()) - askedAt < DOUBLE_CLICK_MS) return
      await attempt(async (s, m) => {
        const { losses, isUnsure } = await lossesOf($, s.root, m.targets)
        const asked = (name: string) => m.lost.find(l => l.name === name)?.commits ?? 0
        if (losses.some(l => l.commits > asked(l.name))) return { ...m, step: 'lost', lost: losses, problem: isUnsure ? words.unsure : null }
        const { done, problem } = await each(m.targets, async b => {
          if (!(await isStill($, s.root, b))) throw new Error(words.moved)
          await (b.isRemote ? deleteRemote($, s.root, b) : deleteLocal($, s.root, b))
        })
        if (done.length > 0) {
          await setDeleted(done)
          $.ui.toast(words.deleted(done.map(b => b.name)))
        }
        return problem ? { ...opened(m.of), isUp: m.isUp, problem } : null
      })
    },

    switchTo: b =>
      attempt(async (s, m) => {
        const status = (await $.session.info()).state?.status
        if (status === 'busy' || status === 'waiting') return { ...m, problem: words.claudeWorks }
        // On no branch, git lets go of the commits made there and calls it a success.
        const left = s.branch.name === null && s.branch.oid ? await floating($, s.root) : 0
        if (left > 0) return { ...m, problem: words.floating(left, (s.branch.oid ?? '').slice(0, 7)) }
        await switchTo($, s.root, b)
        $.ui.toast(words.switched(b.name))
        return null
      }),

    track: b =>
      attempt(async s => {
        const { branch } = await remoteOf($, s.root, b.name)
        await track($, s.root, branch, b)
        $.ui.toast(words.created(branch))
        return opened(`refs/heads/${branch}`)
      }),

    restore: async () => {
      const s = await snapshot()
      if (!s || isActing) return
      isActing = true
      try {
        const { done, failed, problem } = await each(await deleted(), b => restore($, s.root, b))
        await setDeleted(failed)
        $.ui.toast(problem ?? words.restored(done.map(b => b.name)))
        await refresh()
      } finally {
        isActing = false
      }
    },
    forget: async () => {
      await setDeleted([])
    },
  }
}
