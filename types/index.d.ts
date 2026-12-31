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

export type BranchInfo = {
  /** Full name (`refs/heads/main`). */
  full: string
  name: string
  isRemote: boolean
  oid: string
  /** Full name of its own copy on the remote. Null if it follows a branch of another name, or none. */
  upstream: string | null
  /** That copy was deleted. */
  isGone: boolean
  /** The folder it is checked out in, this one or another worktree. */
  worktree: string | null
  /** The branch its remote starts on. */
  isDefault: boolean
}

/** What is asked under a branch: which action, the name to type, whether to delete, and whether to lose commits. */
export type BranchStep = 'actions' | 'create' | 'rename' | 'delete' | 'lost'

/** Commits that no other branch or tag holds. */
export type Loss = { name: string; commits: number }

export type BranchMenu = {
  /** The branch it is open under, by its full name; `gone` for all those whose remote branch was deleted. */
  of: string
  step: BranchStep
  /** Over its row, where there is no room left under it. */
  isUp: boolean
  /** What stands in the field when it is drawn. */
  name: string
  /** What would be deleted, as it was when the question was asked. */
  targets: BranchInfo[]
  /** What would be lost with them, once that was looked for. */
  lost: Loss[]
  /** Why git refused. */
  problem: string | null
  isBusy: boolean
}

export type Snapshot = {
  root: string
  name: string
  branch: Branch
  changes: FileChange[]
  commits: Commit[]
  /** Refs by commit. */
  refs: Record<string, Ref[]>
  /** Every branch of the repo. */
  branches: BranchInfo[]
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

/** What the person unfolded, or closed, under the open row. */
export type Folds = {
  message: boolean
  files: boolean
  /** The folders whose files are put away. */
  closed: string[]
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
      folds: Shaped<Folds>
      found: Shaped<Found | null>
      diff: Shaped<DiffView | null>
      screen: Screen
      /** What the branch list is narrowed to. */
      branchQuery: string
      /** The actions open in the branch list. */
      menu: Shaped<BranchMenu | null>
      /** The branches deleted last, which can be made again. */
      deleted: Shaped<BranchInfo[]>
      /** This session's copy of what `$.store` keeps for all of them. */
      settings: Shaped<GraphSettings>
      isFetching: boolean
      /** The person closed the pane: this session does not open it again unasked. */
      isDismissed: boolean
      /** The minute the ages are counted from. */
      now: number
    }
  }
}
