// What git is asked to show the repo. All of it reads, except `fetch`, which the person starts.
import type { EngineInterface } from 'claude-code'

import type { Branch, Commit, Detail, DiffNote, DiffView, FileChange, Ref, GraphSettings, Snapshot } from '../types'

const FOUND_MAX = 100
/** Commits read at first; each time older ones are asked for, half as many again, so a long way down takes few readings. */
const FIRST = 200
const GROWTH = 1.5
/** The app takes no more than 10000 lines of height, which the tallest rows reach a little past 6000 commits. */
export const MOST = 5_000
/** Under what one drawing may hold, with room for the pane's own words. */
const DIFF_CHARS = 60_000
const SEP = '\x1f'
const LOG_FORMAT = ['%H', '%P', '%an', '%ae', '%ct', '%s'].join('%x1f')
const REF_FIELDS = ['objectname', '*objectname', 'refname', 'symref', 'upstream', 'worktreepath', 'upstream:remotename', 'upstream:remoteref']
const REF_FORMAT = REF_FIELDS.map(field => `%(${field})`).join('%1f')

export class GitError extends Error {}

type Ran = { code: number; out: string; err: string }

export async function git($: EngineInterface, cwd: string, args: string[], timeoutMs = 15_000): Promise<Ran> {
  // Without optional locks a status here never makes a commit there wait for `index.lock`.
  const ran = await $.process
    .run(['git', '--no-optional-locks', '-c', 'core.quotepath=off', ...args], {
      cwd,
      timeoutMs,
      env: { GIT_TERMINAL_PROMPT: '0', LC_ALL: 'C' },
    })
    .catch((error: unknown) => {
      // The folder went, git is missing, or it took too long: the engine's words say which.
      throw new GitError(`git could not read ${cwd} (${error instanceof Error ? error.message : String(error)})`)
    })
  return { code: ran.exitCode, out: ran.stdout, err: ran.stderr }
}

export async function read($: EngineInterface, cwd: string, args: string[]): Promise<string> {
  const ran = await git($, cwd, args)
  if (ran.code !== 0) throw new GitError(ran.err.trim().split('\n')[0] || `git ${args[0]} failed`)
  return ran.out
}

export async function rootOf($: EngineInterface, path: string): Promise<string | null> {
  try {
    const ran = await git($, path, ['rev-parse', '--show-toplevel'], 5_000)
    return ran.code === 0 ? ran.out.trim() || null : null
  } catch {
    return null // no such folder, or no git on this machine
  }
}

export const baseName = (path: string): string => path.split('/').filter(Boolean).pop() ?? path

/** `git status --porcelain=v2 --branch -z`. */
export function parseStatus(out: string): { branch: Branch; changes: FileChange[] } {
  const branch: Branch = { name: null, oid: null, upstream: null, ahead: 0, behind: 0 }
  const changes: FileChange[] = []
  const parts = out.split('\0')
  const change = (status: string, path: string, from: string | null, isStaged: boolean) =>
    changes.push({ status, path, from, added: null, removed: null, isStaged })
  for (let i = 0; i < parts.length; i++) {
    const line = parts[i] ?? ''
    if (line.startsWith('# branch.oid ')) branch.oid = line.slice(13) === '(initial)' ? null : line.slice(13)
    else if (line.startsWith('# branch.head ')) branch.name = line.slice(14) === '(detached)' ? null : line.slice(14)
    else if (line.startsWith('# branch.upstream ')) branch.upstream = line.slice(18)
    else if (line.startsWith('# branch.ab ')) {
      const [, ahead, behind] = /\+(\d+) -(\d+)/.exec(line) ?? []
      branch.ahead = Number(ahead ?? 0)
      branch.behind = Number(behind ?? 0)
    } else if (line.startsWith('? ')) change('?', line.slice(2), null, false)
    else if (/^[12u] /.test(line)) {
      const fields = line.split(' ')
      const [index = '.', work = '.'] = fields[1] ?? '..'
      // Ordinary changes hold 8 fields before the path, renames 9, conflicts 10.
      const path = fields.slice(line[0] === '1' ? 8 : line[0] === '2' ? 9 : 10).join(' ')
      const from = line[0] === '2' ? (parts[++i] ?? null) : null
      if (line[0] === 'u') change('U', path, null, false)
      else change(work !== '.' ? work : index, path, from, work === '.')
    }
  }
  return { branch, changes }
}

export function parseLog(out: string): Commit[] {
  return out.split('\n').flatMap(line => {
    const [hash = '', parents = '', author = '', email = '', at = '0', ...subject] = line.split(SEP)
    if (hash.length < 40) return []
    return [{ hash, parents: parents.split(' ').filter(Boolean), author, email, at: Number(at) * 1000, subject: subject.join(' ') }]
  })
}

/** Badges by commit. A remote branch on the commit of its local twin is a mark on that one. */
export function parseRefs(out: string, current: string | null): { refs: Record<string, Ref[]>; branches: Snapshot['branches'] } {
  const refs: Record<string, Ref[]> = {}
  const branches: Snapshot['branches'] = []
  const lines = out.split('\n').map(line => line.split(SEP))
  const isThere = new Set(lines.map(([, , full]) => full))
  const defaults = new Set(lines.map(([, , , symref]) => symref).filter(Boolean))
  for (const [oid = '', peeled = '', full = '', symref = '', upstream = '', worktree = '', remote = '', remoteRef = ''] of lines) {
    const match = /^refs\/(heads|remotes|tags)\/(.+)$/.exec(full)
    if (!match || symref) continue // origin/HEAD only repeats another ref
    const [, group, name = ''] = match
    const kind = group === 'tags' ? 'tag' : group === 'remotes' ? 'remote' : name === current ? 'head' : 'branch'
    ;(refs[peeled || oid] ??= []).push({ full, name, kind, synced: null })
    if (kind === 'tag') continue
    // `switch -c new origin/other` makes `new` follow `other`: only one of the same name is its own copy.
    const copy = upstream && remote !== '.' && remoteRef === full ? upstream : null
    branches.push({
      full,
      name,
      isRemote: kind === 'remote',
      oid,
      upstream: copy,
      // Cloned from an empty repo, a branch follows one that never was.
      isGone: copy !== null && !isThere.has(copy) && lines.some(([, , other]) => other?.startsWith(`refs/remotes/${remote}/`)),
      worktree: worktree || null,
      isDefault: defaults.has(full),
    })
  }
  const order = { head: 0, branch: 1, remote: 2, tag: 3 }
  for (const [oid, list] of Object.entries(refs)) {
    const twins = new Set<Ref>()
    for (const local of list.filter(r => r.kind === 'head' || r.kind === 'branch')) {
      const twin = list.find(r => r.kind === 'remote' && r.name.slice(r.name.indexOf('/') + 1) === local.name)
      if (!twin) continue
      local.synced = twin.name.slice(0, twin.name.indexOf('/'))
      twins.add(twin)
    }
    refs[oid] = list.filter(r => !twins.has(r)).sort((a, b) => order[a.kind] - order[b.kind])
  }
  branches.sort((a, b) => Number(a.isRemote) - Number(b.isRemote) || a.name.localeCompare(b.name))
  return { refs, branches }
}

export function webOf(remote: string): string | null {
  const match = /^(?:https?:\/\/(?:[^@/]+@)?|(?:ssh:\/\/)?git@)(github\.com|gitlab\.com|bitbucket\.org)[:/]+(.+?)(?:\.git)?\/?$/.exec(remote.trim())
  return match ? `https://${match[1]}/${match[2]}` : null
}

export type Pulse = { status: string; refs: string }

/** What moves when anything in the repo moves; cheap enough to ask every second or two. */
export async function pulseOf($: EngineInterface, root: string): Promise<Pulse> {
  const [status, refs] = await Promise.all([
    read($, root, ['status', '--porcelain=v2', '--branch', '-z']),
    read($, root, ['for-each-ref', `--format=${REF_FORMAT}`, 'refs/heads', 'refs/remotes', 'refs/tags']),
  ])
  return { status, refs }
}

/** A worktree goes by its repo's name: its own folder is often named at random. */
export const nameOf = (root: string, common: string): string =>
  baseName(common.endsWith('/.git') ? common.slice(0, -5) : common.endsWith('.git') ? common.slice(0, -4) : root)

export type View = { filter: string; page: number } & Pick<GraphSettings, 'order' | 'remotes' | 'tags'>

/** How many commits to show once older ones were asked for so many times. */
export const sizeOf = (page: number): number => Math.min(MOST, Math.round(FIRST * GROWTH ** page))

const selection = (filter: string, view: View): string[] => {
  if (filter === 'head') return ['HEAD']
  if (filter !== 'all') return [filter]
  return ['--branches', ...(view.remotes ? ['--remotes'] : []), ...(view.tags ? ['--tags'] : []), 'HEAD']
}

export async function snapshotOf(
  $: EngineInterface,
  root: string,
  pulse: Pulse,
  view: View,
): Promise<Omit<Snapshot, 'fresh'>> {
  const { branch, changes } = parseStatus(pulse.status)
  const { refs, branches } = parseRefs(pulse.refs, branch.name)
  const isKnown = view.filter === 'all' || view.filter === 'head' || branches.some(b => b.full === view.filter)
  const isEmpty = branch.oid === null && branches.length === 0
  const size = sizeOf(view.page)
  const [log, remote, common] = await Promise.all([
    isEmpty
      ? ''
      : read($, root, [
          'log',
          `--${view.order}-order`,
          `--max-count=${size + 1}`,
          `--format=${LOG_FORMAT}`,
          // An orphan checkout has no HEAD commit to name.
          ...selection(isKnown ? view.filter : 'all', view).filter(arg => arg !== 'HEAD' || branch.oid !== null),
          '--',
        ]),
    git($, root, ['remote', 'get-url', 'origin']).then(ran => (ran.code === 0 ? ran.out : '')),
    git($, root, ['rev-parse', '--path-format=absolute', '--git-common-dir']).then(ran => (ran.code === 0 ? ran.out.trim() : '')),
  ])
  const commits = parseLog(log)
  const shown = commits.slice(0, size)
  const isShown = new Set(shown.map(c => c.hash))
  return {
    root,
    name: nameOf(root, common),
    branch,
    changes,
    commits: shown,
    refs: Object.fromEntries(Object.entries(refs).filter(([oid]) => isShown.has(oid))),
    branches,
    hasOlder: commits.length > size,
    web: webOf(remote),
  }
}

/** `--name-status -z` beside `--numstat -z` of the same diff. */
export function parseFiles(names: string, stats: string): FileChange[] {
  const files: FileChange[] = []
  const parts = names.split('\0')
  for (let i = 0; i < parts.length - 1; ) {
    const status = (parts[i++] ?? '')[0] ?? 'M'
    const first = parts[i++] ?? ''
    const isMove = status === 'R' || status === 'C'
    files.push({ status, path: isMove ? (parts[i++] ?? '') : first, from: isMove ? first : null, added: null, removed: null })
  }
  const counted = parseStats(stats)
  return files.map(f => ({ ...f, ...counted.get(f.path) }))
}

/** `--numstat -z`, by path; a binary file has no count. */
function parseStats(out: string): Map<string, { added: number; removed: number }> {
  const counted = new Map<string, { added: number; removed: number }>()
  const rows = out.split('\0')
  for (let i = 0; i < rows.length; i++) {
    const [added, removed, inline] = (rows[i] ?? '').split('\t')
    if (removed === undefined) continue
    // A move leaves the path field empty and writes both names after it.
    const path = inline || (rows[(i += 2)] ?? '')
    if (added !== '-') counted.set(path, { added: Number(added), removed: Number(removed) })
  }
  return counted
}

const sides = (c: Pick<Commit, 'hash' | 'parents'>): string[] => (c.parents[0] ? [c.parents[0], c.hash] : ['--root', c.hash])

/** A merge is told against its first parent: what it brought in. */
export async function detailOf($: EngineInterface, root: string, c: Commit): Promise<Detail> {
  const diff = (how: string) => read($, root, ['diff-tree', '-r', '-M', '-z', '--no-commit-id', how, ...sides(c)])
  const [text, names, stats] = await Promise.all([
    read($, root, ['show', '--no-patch', '--format=%cn%x1f%b', c.hash]),
    diff('--name-status'),
    diff('--numstat'),
  ])
  const [committer = '', body = ''] = text.split(SEP)
  return { hash: c.hash, committer, body: body.trim(), files: parseFiles(names, stats), isLoading: false }
}

/** The uncommitted files with their line counts, where git has them. */
export async function worktreeOf($: EngineInterface, root: string, changes: FileChange[]): Promise<FileChange[]> {
  const ran = await git($, root, ['diff', '--no-ext-diff', '--numstat', '-M', '-z', 'HEAD', '--'])
  if (ran.code !== 0) return changes // no commit yet to compare with
  const counted = parseStats(ran.out)
  return changes.map(f => ({ ...f, ...counted.get(f.path) }))
}

/** Whole hunks up to the room there is: one cut in its middle would not draw as a diff. */
export function trimDiff(raw: string): { source: string; isCut: boolean } {
  const start = raw.search(/^@@ /m)
  if (start < 0) return { source: '', isCut: false }
  let source = ''
  for (const hunk of raw.slice(start).split(/^(?=@@ )/m)) {
    if (source.length + hunk.length > DIFF_CHARS) return { source, isCut: true }
    source += hunk
  }
  return { source, isCut: false }
}

export async function diffOf($: EngineInterface, root: string, c: Commit | null, file: FileChange, context: GraphSettings['context']): Promise<DiffView> {
  const paths = ['--', ...(file.from ? [file.from] : []), file.path]
  const how = ['--no-ext-diff', '-M', `-U${context}`]
  let raw: string
  if (c) raw = await read($, root, ['diff-tree', '-r', '-p', '--no-commit-id', ...how, ...sides(c), ...paths])
  else if (file.status === '?') {
    // Exits 1 when the two differ, which here they always do.
    raw = file.path.endsWith('/') ? '' : (await git($, root, ['diff', '--no-ext-diff', '--no-index', '--', '/dev/null', file.path])).out
  } else {
    const ran = await git($, root, ['diff', ...how, 'HEAD', ...paths])
    // Before the first commit there is no HEAD, only what was staged.
    raw = ran.code === 0 ? ran.out : await read($, root, ['diff', ...how, '--cached', ...paths])
  }
  const { source, isCut } = trimDiff(raw)
  let note: DiffNote | null = null
  if (isCut) note = source ? 'cut' : 'long'
  else if (!source) note = file.path.endsWith('/') ? 'folder' : /^Binary files/m.test(raw) ? 'binary' : 'same'
  return { title: baseName(file.path), path: file.path, from: file.from, commit: c?.hash ?? null, source, note }
}

/** The whole history, not the page: by message, by author, or by hash. */
export async function searchCommits($: EngineInterface, root: string, query: string): Promise<Commit[]> {
  const base = ['log', '--branches', '--remotes', '--tags', `--max-count=${FOUND_MAX}`, `--format=${LOG_FORMAT}`, '-i', '--fixed-strings']
  const [byText, byAuthor, byHash] = await Promise.all([
    read($, root, [...base, `--grep=${query}`, '--']),
    read($, root, [...base, `--author=${query}`, '--']),
    /^[0-9a-f]{4,40}$/i.test(query)
      ? git($, root, ['log', '--max-count=1', `--format=${LOG_FORMAT}`, query, '--']).then(ran => (ran.code === 0 ? ran.out : ''))
      : '',
  ])
  const found = new Map([byHash, byText, byAuthor].flatMap(parseLog).map(c => [c.hash, c]))
  return [...found.values()].sort((a, b) => b.at - a.at).slice(0, FOUND_MAX)
}

/** Pruned, or the branches deleted on a remote would stay in the graph. The local ones are never touched. */
export async function fetchAll($: EngineInterface, root: string): Promise<string | null> {
  const ran = await git($, root, ['fetch', '--all', '--prune', '--quiet'], 120_000)
  return ran.code === 0 ? null : (ran.err.trim().split('\n').pop() ?? 'git fetch failed')
}
