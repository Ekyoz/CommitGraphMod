import { expect, test } from 'claude-code/testing'

import { nameOf, parseFiles, parseLog, parseRefs, parseStatus, trimDiff, webOf } from './git'

const A = 'a'.repeat(40)
const B = 'b'.repeat(40)

test('status: the branch, and each kind of change', () => {
  const { branch, changes } = parseStatus(
    [
      `# branch.oid ${A}`,
      '# branch.head main',
      '# branch.upstream origin/main',
      '# branch.ab +2 -3',
      `1 .M N... 100644 100644 100644 ${A} ${A} src/with space.ts`,
      `1 A. N... 000000 100644 100644 ${A} ${A} new.ts`,
      `2 R. N... 100644 100644 100644 ${A} ${A} R100 to.ts`,
      'from.ts',
      `u UU N... 100644 100644 100644 100644 ${A} ${A} ${A} clash.ts`,
      '? notes.md',
      '',
    ].join('\0'),
  )
  expect(branch).toEqual({ name: 'main', oid: A, upstream: 'origin/main', ahead: 2, behind: 3 })
  expect(changes.map(c => [c.status, c.path, c.from, c.isStaged])).toEqual([
    ['M', 'src/with space.ts', null, false],
    ['A', 'new.ts', null, true],
    ['R', 'to.ts', 'from.ts', true],
    ['U', 'clash.ts', null, false],
    ['?', 'notes.md', null, false],
  ])
})

test('status: a detached HEAD and a repo without a commit have no name, no hash', () => {
  expect(parseStatus(`# branch.oid ${A}\0# branch.head (detached)\0`).branch.name).toBe(null)
  expect(parseStatus('# branch.oid (initial)\0# branch.head main\0').branch.oid).toBe(null)
})

test('log: parents, and dates in milliseconds', () => {
  const [merge, root] = parseLog(`${A}\x1f${B} ${A}\x1fAda\x1fada@x\x1f100\x1fmerge: it\n${B}\x1f\x1fAda\x1fada@x\x1f50\x1ffirst\n`)
  expect(merge?.parents).toEqual([B, A])
  expect(merge?.at).toBe(100_000)
  expect(root?.parents).toEqual([])
})

test('refs: a remote twin folds into its branch, an annotated tag sits on its commit', () => {
  const { refs, branches } = parseRefs(
    [
      `${A}\x1f\x1frefs/heads/main\x1f`,
      `${A}\x1f\x1frefs/remotes/origin/main\x1f`,
      `${A}\x1f\x1frefs/remotes/origin/HEAD\x1frefs/remotes/origin/main`,
      `${B}\x1f${A}\x1frefs/tags/v1\x1f`,
      `${B}\x1f\x1frefs/remotes/origin/feat/x\x1f`,
    ].join('\n'),
    'main',
  )
  expect(refs[A]?.map(r => [r.kind, r.name, r.synced])).toEqual([
    ['head', 'main', 'origin'],
    ['tag', 'v1', null],
  ])
  expect(refs[B]?.map(r => r.name)).toEqual(['origin/feat/x'])
  expect(branches.map(b => b.full)).toEqual(['refs/heads/main', 'refs/remotes/origin/feat/x', 'refs/remotes/origin/main'])
})

test('files: names and counts of the same diff, moves included', () => {
  const files = parseFiles('M\0a.ts\0R090\0old.ts\0new.ts\0A\0pic.png\0', '3\t1\ta.ts\0' + '2\t0\t\0old.ts\0new.ts\0' + '-\t-\tpic.png\0')
  expect(files.map(f => [f.status, f.path, f.from, f.added, f.removed])).toEqual([
    ['M', 'a.ts', null, 3, 1],
    ['R', 'new.ts', 'old.ts', 2, 0],
    ['A', 'pic.png', null, null, null],
  ])
})

test('a long diff is cut between hunks, never inside one', () => {
  const hunk = (n: number) => `@@ -${n} +${n} @@\n+${'x'.repeat(40_000)}\n`
  const { source, isCut } = trimDiff(`diff --git a/a b/a\n--- a/a\n+++ b/a\n${hunk(1)}${hunk(2)}`)
  expect(isCut).toBe(true)
  expect(source).toBe(hunk(1))
})

test('the web page of a remote, without what it holds of a login', () => {
  expect(webOf('git@github.com:/me/repo.git\n')).toBe('https://github.com/me/repo')
  expect(webOf('https://user:secret@github.com/me/repo.git')).toBe('https://github.com/me/repo')
  expect(webOf('/srv/git/repo.git')).toBe(null)
})

test('a worktree goes by the name of its repo', () => {
  expect(nameOf('/w/calm-turing', '/code/back/.git')).toBe('back')
  expect(nameOf('/code/back', '')).toBe('back')
})

test('refs: what there is to know before acting on a branch', () => {
  const line = (full: string, symref = '', copy = '', worktree = '') => {
    const upstream = copy.replace('refs/heads/', 'refs/remotes/origin/')
    return [A, '', full, symref, upstream, worktree, copy && 'origin', copy].join('\x1f')
  }
  const { branches } = parseRefs(
    [
      line('refs/heads/main', '', 'refs/heads/main', '/code/app'),
      line('refs/heads/done', '', 'refs/heads/done'),
      // Started from a remote branch that was then deleted: this one never was.
      line('refs/heads/part2', '', 'refs/heads/done'),
      line('refs/heads/feat', '', 'refs/heads/main'),
      line('refs/heads/alone'),
      // Its upstream is a local branch that went: nothing was deleted on a remote.
      [A, '', 'refs/heads/stacked', '', 'refs/heads/base', '', '.', 'refs/heads/base'].join('\x1f'),
      // From the clone of an empty repo: nothing of that remote was ever here.
      [A, '', 'refs/heads/first', '', 'refs/remotes/void/first', '', 'void', 'refs/heads/first'].join('\x1f'),
      line('refs/remotes/origin/HEAD', 'refs/remotes/origin/main'),
      line('refs/remotes/origin/main'),
      line('refs/remotes/origin/other'),
    ].join('\n'),
    'main',
  )
  const by = Object.fromEntries(branches.map(b => [b.name, b]))
  expect(by.main).toEqual({ full: 'refs/heads/main', name: 'main', isRemote: false, oid: A, upstream: 'refs/remotes/origin/main', isGone: false, worktree: '/code/app', isDefault: false })
  expect(branches.filter(b => b.isGone).map(b => b.name)).toEqual(['done'])
  expect(branches.filter(b => b.isDefault).map(b => b.name)).toEqual(['origin/main'])
  for (const name of ['alone', 'part2', 'feat', 'stacked']) expect(by[name]?.upstream).toBe(null)
  expect(by.alone?.worktree).toBe(null)
})
