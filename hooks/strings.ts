// Every word the pane says, in each language it speaks.
import type { DiffNote, GraphSettings } from '../types'
import type { ChoiceKey, SECTIONS } from './settings'

export type Strings = {
  months: readonly string[]
  now: string
  minutes: (n: number) => string
  hours: (n: number) => string
  days: (n: number) => string
  fullDate: (day: number, month: string, year: number, time: string) => string

  title: string
  commandHint: string
  openedRepo: (name: string) => string
  terminal: string
  loading: string
  noRepo: string

  goToHead: string
  refresh: string
  refreshing: string
  close: string
  detached: (hash: string) => string
  settingsButton: string
  search: string

  allBranches: string
  branchButton: (name: string) => string
  filterBranches: string
  local: string
  remote: string
  noBranch: string
  moreBranches: (n: number) => string

  uncommitted: string
  staged: string
  stagedCount: (n: number) => string
  conflicts: (n: number) => string
  files: (n: number) => string
  moreFiles: (n: number) => string
  noFiles: string
  readingFiles: string
  committedBy: (name: string) => string
  noSubject: string
  noCommits: string
  copyHash: string
  copied: (hash: string) => string
  notCopied: string
  linkCopied: string
  addToPrompt: string
  mention: (hash: string, subject: string) => string
  openOn: (host: string | null) => string
  loadingOlder: string
  mostLoaded: (n: number) => string
  graphOf: (n: number) => string
  commitLabel: (hash: string, subject: string) => string
  fileLabel: (path: string, word: string) => string
  fileWords: Record<string, string>

  searching: string
  noResults: string
  mostRecent: (n: number) => string
  results: (n: number) => string

  pickFile: string
  uncommittedDiff: string
  notes: Record<DiffNote, string>
  movedFrom: (path: string) => string

  settings: string
  on: string
  off: string
  reset: string
  sections: Record<(typeof SECTIONS)[number]['name'], string>
  labels: Record<keyof GraphSettings, string>
  hints: Partial<Record<keyof GraphSettings, string>>
  options: { [K in ChoiceKey]: Record<GraphSettings[K], string> }
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
const pluriel = (n: number, un: string, plusieurs: string) => `${n} ${n > 1 ? plusieurs : un}`

const en: Strings = {
  months: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  now: 'now',
  minutes: n => `${n} min`,
  hours: n => `${n} h`,
  days: n => `${n} d`,
  fullDate: (day, month, year, time) => `${month} ${day}, ${year} at ${time}`,

  title: 'Commits',
  commandHint: 'Open the commit graph of the repository',
  openedRepo: name => `Opened the commit graph of ${name}.`,
  terminal: 'The commit graph draws in the desktop app.',
  loading: 'Reading the repository…',
  noRepo: 'This folder is not a git repository.',

  goToHead: 'Go to HEAD',
  refresh: 'Refresh',
  refreshing: 'Refreshing…',
  close: 'Close settings',
  detached: hash => `detached at ${hash}`,
  settingsButton: 'Settings',
  search: 'Search commits',

  allBranches: 'All branches',
  branchButton: name => `Showing ${name}, change`,
  filterBranches: 'Filter branches',
  local: 'Local',
  remote: 'Remote',
  noBranch: 'No branch matches.',
  moreBranches: n => `${n} more. Type to narrow the list.`,

  uncommitted: 'Uncommitted changes',
  staged: 'staged',
  stagedCount: n => `${n} staged`,
  conflicts: n => plural(n, 'conflict', 'conflicts'),
  files: n => plural(n, 'file', 'files'),
  moreFiles: n => `and ${plural(n, 'more file', 'more files')}`,
  noFiles: 'No file changed',
  readingFiles: 'Reading files…',
  committedBy: name => `, committed by ${name}`,
  noSubject: '(no message)',
  noCommits: 'No commits yet.',
  copyHash: 'Copy hash',
  copied: hash => `Copied ${hash}`,
  notCopied: 'Could not copy here',
  linkCopied: 'Link copied',
  addToPrompt: 'Add to prompt',
  mention: (hash, subject) => `commit ${hash} ("${subject}") `,
  openOn: host => (host ? `Open on ${host}` : 'Open online'),
  loadingOlder: 'Loading older commits…',
  mostLoaded: n => `The ${n.toLocaleString('en')} most recent commits are here. Search finds the older ones.`,
  graphOf: n => `Graph of ${plural(n, 'commit', 'commits')}`,
  commitLabel: (hash, subject) => `Commit ${hash}, ${subject}`,
  fileLabel: (path, word) => `Diff of ${path}, ${word}`,
  fileWords: { A: 'added', '?': 'untracked', D: 'deleted', U: 'in conflict', R: 'renamed', C: 'copied', M: 'modified' },

  searching: 'Searching…',
  noResults: 'No commit found',
  mostRecent: n => `The ${n} most recent`,
  results: n => plural(n, 'result', 'results'),

  pickFile: 'Choose a file in the commit graph.',
  uncommittedDiff: 'uncommitted changes',
  notes: {
    cut: 'This diff is long: only its start is shown.',
    long: 'This diff is too long to show here.',
    folder: 'New folder, not tracked by git yet.',
    binary: 'Binary file.',
    same: 'No line changed.',
  },
  movedFrom: path => `Moved from ${path}, content unchanged.`,

  settings: 'Settings',
  on: 'on',
  off: 'off',
  reset: 'Reset to defaults',
  sections: { general: 'General', graph: 'Graph', shown: 'Shown on the graph', diff: 'Diff' },
  labels: {
    language: 'Language',
    autoOpen: 'Open by itself in a git repository',
    promptButton: 'Button under the text box',
    refresh: 'Look for changes',
    autoFetch: 'Fetch remotes',
    view: 'Branches at start',
    order: 'Order',
    rowHeight: 'Row height',
    lines: 'Lines',
    colors: 'Colors',
    remotes: 'Remote branches',
    tags: 'Tags',
    worktree: 'Uncommitted changes',
    avatars: 'Avatars',
    author: 'Author',
    hash: 'Hash',
    dates: 'Dates',
    context: 'Lines around a change',
  },
  hints: { autoOpen: 'Otherwise, type /commit-graph', autoFetch: 'Runs git fetch --all --prune while the pane is open' },
  options: {
    language: { en: 'English', fr: 'Français' },
    refresh: { 1: 'Every second', 2: 'Every 2 s', 5: 'Every 5 s', 15: 'Every 15 s' },
    autoFetch: { off: 'By hand', 5: 'Every 5 min', 15: 'Every 15 min', 60: 'Every hour' },
    view: { all: 'All branches', head: 'HEAD' },
    order: { date: 'By date', topo: 'Branch by branch' },
    rowHeight: { compact: 'Compact', normal: 'Normal', roomy: 'Roomy' },
    lines: { curved: 'Curved', angular: 'Straight' },
    colors: { vivid: 'Vivid', soft: 'Soft', mono: 'HEAD only' },
    author: { auto: 'When there is room', always: 'Always', never: 'Never' },
    hash: { auto: 'When there is room', always: 'Always', never: 'Never' },
    dates: { relative: 'Relative', absolute: 'Date and time' },
    context: { 3: '3', 10: '10', 25: '25' },
  },
}

const fr: Strings = {
  months: ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'],
  now: '< 1 min',
  minutes: n => `${n} min`,
  hours: n => `${n} h`,
  days: n => `${n} j`,
  fullDate: (day, month, year, time) => `${day} ${month} ${year} à ${time}`,

  title: 'Commits',
  commandHint: 'Ouvrir le graphe des commits du dépôt',
  openedRepo: name => `Graphe des commits de ${name} ouvert.`,
  terminal: 'Le graphe des commits se dessine dans l’app de bureau.',
  loading: 'Lecture du dépôt…',
  noRepo: 'Ce dossier n’est pas un dépôt git.',

  goToHead: 'Aller à HEAD',
  refresh: 'Actualiser',
  refreshing: 'Actualisation…',
  close: 'Fermer les réglages',
  detached: hash => `détaché sur ${hash}`,
  settingsButton: 'Réglages',
  search: 'Chercher un commit',

  allBranches: 'Toutes les branches',
  branchButton: name => `Affiche ${name}, changer`,
  filterBranches: 'Filtrer les branches',
  local: 'Locales',
  remote: 'Distantes',
  noBranch: 'Aucune branche ne correspond.',
  moreBranches: n => `Encore ${n}. Tape un nom pour réduire la liste.`,

  uncommitted: 'Modifications en cours',
  staged: 'indexé',
  stagedCount: n => pluriel(n, 'indexé', 'indexés'),
  conflicts: n => `${n} en conflit`,
  files: n => pluriel(n, 'fichier', 'fichiers'),
  moreFiles: n => `et ${pluriel(n, 'autre fichier', 'autres fichiers')}`,
  noFiles: 'Aucun fichier modifié',
  readingFiles: 'Lecture des fichiers…',
  committedBy: name => `, committé par ${name}`,
  noSubject: '(sans message)',
  noCommits: 'Aucun commit pour l’instant.',
  copyHash: 'Copier le hash',
  copied: hash => `${hash} copié`,
  notCopied: 'Copie impossible ici',
  linkCopied: 'Lien copié',
  addToPrompt: 'Ajouter au prompt',
  mention: (hash, subject) => `le commit ${hash} (« ${subject} ») `,
  openOn: host => (host ? `Ouvrir sur ${host}` : 'Ouvrir en ligne'),
  loadingOlder: 'Chargement des commits plus anciens…',
  mostLoaded: n => `Voici les ${n.toLocaleString('fr')} commits les plus récents. La recherche trouve les plus anciens.`,
  graphOf: n => `Graphe de ${pluriel(n, 'commit', 'commits')}`,
  commitLabel: (hash, subject) => `Commit ${hash}, ${subject}`,
  fileLabel: (path, word) => `Diff de ${path}, ${word}`,
  fileWords: { A: 'ajouté', '?': 'non suivi', D: 'supprimé', U: 'en conflit', R: 'renommé', C: 'copié', M: 'modifié' },

  searching: 'Recherche…',
  noResults: 'Aucun commit trouvé',
  mostRecent: n => `Les ${n} plus récents`,
  results: n => pluriel(n, 'résultat', 'résultats'),

  pickFile: 'Choisis un fichier dans le graphe des commits.',
  uncommittedDiff: 'modifications en cours',
  notes: {
    cut: 'Ce diff est long : seul le début est affiché.',
    long: 'Ce diff est trop long pour être affiché ici.',
    folder: 'Nouveau dossier, pas encore suivi par git.',
    binary: 'Fichier binaire.',
    same: 'Aucune ligne modifiée.',
  },
  movedFrom: path => `Déplacé depuis ${path}, contenu inchangé.`,

  settings: 'Réglages',
  on: 'oui',
  off: 'non',
  reset: 'Rétablir les réglages par défaut',
  sections: { general: 'Général', graph: 'Graphe', shown: 'Affiché sur le graphe', diff: 'Diff' },
  labels: {
    language: 'Langue',
    autoOpen: 'S’ouvrir seul dans un dépôt git',
    promptButton: 'Bouton sous la zone de texte',
    refresh: 'Chercher les changements',
    autoFetch: 'Fetch des dépôts distants',
    view: 'Branches au départ',
    order: 'Ordre',
    rowHeight: 'Hauteur des lignes',
    lines: 'Traits',
    colors: 'Couleurs',
    remotes: 'Branches distantes',
    tags: 'Tags',
    worktree: 'Modifications en cours',
    avatars: 'Avatars',
    author: 'Auteur',
    hash: 'Hash',
    dates: 'Dates',
    context: 'Lignes autour d’un changement',
  },
  hints: { autoOpen: 'Sinon, tape /commit-graph', autoFetch: 'Lance git fetch --all --prune tant que le panneau est ouvert' },
  options: {
    language: { en: 'English', fr: 'Français' },
    refresh: { 1: 'Chaque seconde', 2: 'Toutes les 2 s', 5: 'Toutes les 5 s', 15: 'Toutes les 15 s' },
    autoFetch: { off: 'À la main', 5: 'Toutes les 5 min', 15: 'Toutes les 15 min', 60: 'Chaque heure' },
    view: { all: 'Toutes les branches', head: 'HEAD' },
    order: { date: 'Par date', topo: 'Branche par branche' },
    rowHeight: { compact: 'Compacte', normal: 'Normale', roomy: 'Aérée' },
    lines: { curved: 'Courbes', angular: 'Droits' },
    colors: { vivid: 'Vives', soft: 'Douces', mono: 'HEAD seulement' },
    author: { auto: 'S’il y a la place', always: 'Toujours', never: 'Jamais' },
    hash: { auto: 'S’il y a la place', always: 'Toujours', never: 'Jamais' },
    dates: { relative: 'Relatives', absolute: 'Date et heure' },
    context: { 3: '3', 10: '10', 25: '25' },
  },
}

export const stringsOf = (language: GraphSettings['language']): Strings => (language === 'fr' ? fr : en)
