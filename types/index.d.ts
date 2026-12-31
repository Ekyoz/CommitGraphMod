export type RefKind = 'head' | 'branch' | 'remote' | 'tag'

export type Ref = {
  /** Full name (`refs/heads/main`): what git is given. */
  full: string
  name: string
  kind: RefKind
  /** The remote (`origin`) that holds the same branch on the same commit. */
  synced: string | null
}

export type Commit = {
  hash: string
  parents: string[]
  author: string
  email: string
  /** Milliseconds since the epoch. */
  at: number
  subject: string
}

export type FileChange = {
  /** `M`, `A`, `D`, `R`, `C`, `T`, `U` (conflict) or `?` (untracked). */
  status: string
  path: string
  from: string | null
  added: number | null
  removed: number | null
  isStaged?: boolean
}

export type Branch = {
  /** The checked-out branch; null when HEAD is detached. */
  name: string | null
  /** Null before the first commit. */
  oid: string | null
  upstream: string | null
  ahead: number
  behind: number
}

export type Snapshot = {
  root: string
  name: string
  branch: Branch
  changes: FileChange[]
  commits: Commit[]
  /** Refs by commit. */
  refs: Record<string, Ref[]>
  /** Every branch of the repo, for the filter. */
  branches: { full: string; name: string; isRemote: boolean }[]
  hasOlder: boolean
  /** `https://github.com/owner/repo`, when the remote is a known web host. */
  web: string | null
  /** Commits that appeared while the pane was watching. */
  fresh: string[]
}

export type Watch = {
  /** `all`, `head`, or a branch's full name; null is what the settings say. */
  filter: string | null
  /** How many times older commits were loaded: they add up under the first ones. */
  page: number
  error: string | null
  isLoaded: boolean
}

export type Detail = {
  hash: string
  body: string
  committer: string
  files: FileChange[]
  isLoading: boolean
}

export type Found = { query: string; commits: Commit[]; isLoading: boolean }

/** What stands in for a diff, or beside one that was cut. */
export type DiffNote = 'cut' | 'long' | 'folder' | 'binary' | 'same'

export type DiffView = {
  title: string
  path: string
  /** Where a moved file was. */
  from: string | null
  /** Null for the uncommitted changes. */
  commit: string | null
  source: string
  note: DiffNote | null
}

/** What the pane shows under its header. */
export type Screen = 'graph' | 'branches' | 'settings'

export type GraphSettings = {
  language: 'en' | 'fr'
  autoOpen: boolean
  /** A button under the text box that opens the pane. */
  promptButton: boolean
  /** Seconds between two looks at the repo. */
  refresh: '1' | '2' | '5' | '15'
  /** Minutes between two fetches. */
  autoFetch: 'off' | '5' | '15' | '60'
  view: 'all' | 'head'
  order: 'date' | 'topo'
  rowHeight: 'compact' | 'normal' | 'roomy'
  lines: 'curved' | 'angular'
  colors: 'vivid' | 'soft' | 'mono'
  remotes: boolean
  tags: boolean
  worktree: boolean
  avatars: boolean
  author: 'auto' | 'always' | 'never'
  hash: 'auto' | 'always' | 'never'
  dates: 'relative' | 'absolute'
  /** Unchanged lines around a change in a diff. */
  context: '3' | '10' | '25'
}

declare module 'claude-code' {
  interface PluginState {
    'commit-graph': {
      snapshot: Shaped<Snapshot | null>
      watch: Shaped<Watch>
      /** The open row: a commit's hash, `worktree`, or null. */
      selected: string | null
      detail: Shaped<Detail | null>
      found: Shaped<Found | null>
      diff: Shaped<DiffView | null>
      screen: Screen
      /** What the branch list is narrowed to. */
      branchQuery: string
      /** This session's copy of what `$.store` keeps for all of them. */
      settings: Shaped<GraphSettings>
      isFetching: boolean
      /** The person closed the pane: this session does not open it again unasked. */
      isDismissed: boolean
      /** The session's folder is in a repo: the button under the text box shows. */
      isInRepo: boolean
      /** The minute the ages are counted from. */
      now: number
    }
  }
}
