// The git commands that change branches. Each is started by the person, and none is forced: git still
// refuses to overwrite a branch or uncommitted files.
import type { EngineInterface } from 'claude-code'

import type { BranchInfo, Loss } from '../types'
import { git, GitError, read } from './git'

/** A push goes over the network, and both a push and a switch may run hooks of the repo. */
const LONG_MS = 120_000

/** The words of git that say why, without its marks and its hints. */
export function reasonOf(err: string): string {
  const lines = err.split('\n').filter(line => line.trim() && !line.startsWith('hint:'))
  const at = [/^remote: error: /, /^ ! /, /^(fatal|error): /].map(mark => lines.findIndex(line => mark.test(line))).find(n => n >= 0) ?? 0
  const said = (lines[at] ?? '').replace(/^remote: /, '').replace(/^(?:(?:fatal|error): | ! )/, '').replace(/\s+/g, ' ').trim()
  // The files it speaks of come under it, one a line.
  const rest = lines.slice(at + 1)
  const end = rest.findIndex(line => !line.startsWith('\t'))
  const files = rest.slice(0, end < 0 ? undefined : end).map(line => line.trim())
  return files.length > 0 ? `${said} ${files.slice(0, 3).join(', ')}${files.length > 3 ? '…' : ''}` : said
}

async function change($: EngineInterface, root: string, args: string[]): Promise<void> {
  const ran = await git($, root, args, LONG_MS)
  if (ran.code !== 0) throw new GitError(reasonOf(ran.err) || `git ${args[0]} failed`)
}

const shortOf = (remoteRef: string) => remoteRef.replace('refs/remotes/', '')

/**
 * Counts the commits of a branch that nothing else would hold once the targets are gone. `--exclude` is for the
 * next `--branches` or `--remotes` alone, and takes the name without `refs/heads/`. HEAD is not among what holds
 * them: on no branch, it lets go of them at the next switch.
 */
export function lostArgs(b: BranchInfo, targets: BranchInfo[], isCopyThere: boolean): string[] {
  const goes = (isRemote: boolean) => targets.filter(x => x.isRemote === isRemote).map(x => x.name)
  const copy = b.upstream && !isCopyThere ? [shortOf(b.upstream)] : []
  const without = (names: string[]) => names.map(name => `--exclude=${name}`)
  return ['rev-list', '--count', b.full, '--not', ...without(goes(false)), '--branches', ...without([...goes(true), ...copy]), '--remotes', '--tags']
}

/** Whether the remote still has the branch as it was last seen here. Null if it does not answer. */
async function isCopyThere($: EngineInterface, root: string, upstream: string): Promise<boolean | null> {
  const { remote, branch } = await remoteOf($, root, shortOf(upstream))
  const seen = await git($, root, ['rev-parse', '--verify', '--quiet', upstream])
  const said = await git($, root, ['ls-remote', '--heads', remote, `refs/heads/${branch}`]).catch(() => null)
  return said?.code === 0 ? said.out.split('\t')[0] === seen.out.trim() : null
}

/**
 * What would be lost: git erases in time the commits that nothing holds. What is known here of the remote may be
 * old, so it is asked whenever its copy of the branch is all that is left.
 */
export async function lossesOf($: EngineInterface, root: string, targets: BranchInfo[]): Promise<{ losses: Loss[]; isUnsure: boolean }> {
  const losses: Loss[] = []
  let isUnsure = false
  for (const b of targets) {
    const count = async (isThere: boolean) => Number((await read($, root, lostArgs(b, targets, isThere))).trim())
    let commits = await count(false)
    if (commits > 0 && b.upstream && !b.isGone) {
      const isThere = await isCopyThere($, root, b.upstream)
      if (isThere) commits = await count(true)
      if (isThere === null) isUnsure = true
    }
    if (commits > 0) losses.push({ name: b.name, commits })
  }
  return { losses, isUnsure }
}

/** Commits that only HEAD holds, when it is on no branch. */
export async function floating($: EngineInterface, root: string): Promise<number> {
  return Number((await read($, root, ['rev-list', '--count', 'HEAD', '--not', '--branches', '--remotes', '--tags'])).trim())
}

/** Whether a branch is still on the commit it was on. */
export async function isStill($: EngineInterface, root: string, b: BranchInfo): Promise<boolean> {
  const ran = await git($, root, ['rev-parse', '--verify', '--quiet', b.full])
  return ran.out.trim() === b.oid
}

/** Git reads `@{-1}` as the last branch and prints that one: only a name that comes back as it went is one. */
export async function isName($: EngineInterface, root: string, name: string): Promise<boolean> {
  const ran = await git($, root, ['check-ref-format', '--branch', name])
  return ran.code === 0 && ran.out.trim() === name
}

export function remoteIn(name: string, remotes: string[]): { remote: string; branch: string } | null {
  const [remote] = remotes.filter(r => name.startsWith(`${r}/`)).sort((a, b) => b.length - a.length)
  return remote ? { remote, branch: name.slice(remote.length + 1) } : null
}

/** The remote that `origin/feat/x` is on, and its name there. */
export async function remoteOf($: EngineInterface, root: string, name: string): Promise<{ remote: string; branch: string }> {
  const found = remoteIn(name, (await read($, root, ['remote'])).split('\n').filter(Boolean))
  if (!found) throw new GitError(`no remote holds ${name}`)
  return found
}

export function switchTo($: EngineInterface, root: string, b: BranchInfo): Promise<void> {
  return change($, root, ['switch', '--no-guess', b.name])
}

export function createFrom($: EngineInterface, root: string, name: string, b: BranchInfo): Promise<void> {
  return change($, root, ['branch', '--no-track', name, b.full])
}

/** A local branch that follows the remote one. */
export function track($: EngineInterface, root: string, name: string, b: BranchInfo): Promise<void> {
  return change($, root, ['branch', '--track', name, b.full])
}

export function rename($: EngineInterface, root: string, b: BranchInfo, name: string): Promise<void> {
  return change($, root, ['branch', '-m', b.name, name])
}

export function deleteLocal($: EngineInterface, root: string, b: BranchInfo): Promise<void> {
  return change($, root, ['branch', '-D', b.name])
}

/** A push of nothing but this: `push.followTags` would send the person's tags along. */
async function pushTo($: EngineInterface, root: string, b: BranchInfo, from: string, expected: string): Promise<void> {
  const { remote, branch } = await remoteOf($, root, b.name)
  await change($, root, ['push', '--no-follow-tags', `--force-with-lease=refs/heads/${branch}:${expected}`, remote, `${from}:refs/heads/${branch}`])
}

/** The remote refuses if the branch is no longer on the commit seen here. */
export function deleteRemote($: EngineInterface, root: string, b: BranchInfo): Promise<void> {
  return pushTo($, root, b, '', b.oid)
}

/** Makes a deleted branch again where it was, unless one of that name is there now. */
export async function restore($: EngineInterface, root: string, b: BranchInfo): Promise<void> {
  if (b.isRemote) return pushTo($, root, b, b.oid, '')
  await change($, root, ['branch', '--no-track', b.name, b.oid])
  // Git forgot what it followed. Without it the branch is still back.
  if (b.upstream && !b.isGone) await git($, root, ['branch', `--set-upstream-to=${b.upstream}`, b.name])
}
