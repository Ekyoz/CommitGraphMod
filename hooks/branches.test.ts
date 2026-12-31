import { expect, test } from 'claude-code/testing'

import type { BranchInfo } from '../types'
import { lostArgs, reasonOf, remoteIn } from './branches'

const of = (name: string, isRemote = false): BranchInfo => ({
  full: `refs/${isRemote ? 'remotes' : 'heads'}/${name}`,
  name,
  isRemote,
  oid: 'a'.repeat(40),
  upstream: null,
  isGone: false,
  worktree: null,
  isDefault: false,
})

test('lost commits: each branch that goes is left out right before the option that would bring it back', () => {
  const pushed = { ...of('b/c'), upstream: 'refs/remotes/origin/b/c' }
  const args = (b: BranchInfo, targets: BranchInfo[], isCopyThere: boolean) => lostArgs(b, targets, isCopyThere).join(' ')
  // Its copy on the remote may be gone since it was last seen: it counts only once it is known to be there.
  expect(args(pushed, [of('a'), pushed], false)).toBe('rev-list --count refs/heads/b/c --not --exclude=a --exclude=b/c --branches --exclude=origin/b/c --remotes --tags')
  expect(args(pushed, [of('a'), pushed], true)).toBe('rev-list --count refs/heads/b/c --not --exclude=a --exclude=b/c --branches --remotes --tags')
  expect(args(of('origin/x', true), [of('origin/x', true)], false)).toBe('rev-list --count refs/remotes/origin/x --not --branches --exclude=origin/x --remotes --tags')
})

test('the remote of a branch, even where both names hold slashes', () => {
  expect(remoteIn('origin/feat/x', ['origin'])).toEqual({ remote: 'origin', branch: 'feat/x' })
  expect(remoteIn('team/a/feat/x', ['team', 'team/a'])).toEqual({ remote: 'team/a', branch: 'feat/x' })
  expect(remoteIn('gone/x', ['origin'])).toBe(null)
})

test('what git says, without its marks and its hints', () => {
  expect(reasonOf("fatal: a branch named 'main' already exists\n")).toBe("a branch named 'main' already exists")
  expect(
    reasonOf(
      'error: Your local changes to the following files would be overwritten by checkout:\n\ta.ts\n\tb.ts\nPlease commit your changes or stash them before you switch branches.\nAborting\n',
    ),
  ).toBe('Your local changes to the following files would be overwritten by checkout: a.ts, b.ts')
  expect(reasonOf('To ../far.git\n ! [rejected]        (delete) -> live/x (stale info)\nerror: failed to push some refs to ../far.git\n')).toBe(
    '[rejected] (delete) -> live/x (stale info)',
  )
  expect(
    reasonOf(
      'remote: error: GH006: Protected branch update failed for refs/heads/main.        \nTo github.com:me/app.git\n ! [remote rejected] main (protected branch hook declined)\nerror: failed to push\n',
    ),
  ).toBe('GH006: Protected branch update failed for refs/heads/main.')
  expect(reasonOf('')).toBe('')
})
