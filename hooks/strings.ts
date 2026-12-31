// Every word the pane says, in each language it speaks.
import type { DiffNote, GraphSettings, Loss } from '../types'
import type { ChoiceKey, SECTIONS } from './settings'
import { digits } from './words'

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

  branch: {
    menu: (name: string) => string
    switch: string
    track: string
    newBranch: string
    create: string
    rename: string
    copy: string
    delete: string
    deleteRemote: string
    anyway: string
    cancel: string
    working: string
    name: string
    from: (name: string) => string
    renameThis: (name: string) => string
    remoteKeeps: string
    badName: string
    taken: (name: string) => string
    ask: (name: string, isOnRemote: boolean) => string
    askRemote: (name: string) => string
    lost: (losses: Loss[], areMany: boolean) => string
    unsure: string
    floating: (n: number, hash: string) => string
    isCurrent: string
    isDefault: string
    elsewhere: (path: string) => string
    claudeWorks: string
    isGone: string
    gone: (n: number) => string
    clean: string
    askGone: string
    askAnyway: string
    names: (names: string, more: number) => string
    switched: (name: string) => string
    created: (name: string) => string
    renamed: (from: string, to: string) => string
    deleted: (names: string[]) => string
    moved: string
    wereDeleted: (n: number) => string
    restore: string
    forget: string
    restored: (names: string[]) => string
    stale: string
  }

  uncommitted: string
  staged: string
  stagedCount: (n: number) => string
  conflicts: (n: number) => string
  files: (n: number) => string
  moreFiles: (n: number) => string
  allFiles: (n: number) => string
  showMoreFiles: string
  fewerFiles: string
  filesIn: (folder: string) => string
  wasNamed: (path: string) => string
  /** How many lines came or went, with a mark between the thousands. */
  lines: (n: number) => string
  noFiles: string
  readingFiles: string
  committedBy: (name: string) => string
  wholeMessage: string
  /** Where even all that can be shown is not the whole. */
  moreMessage: string
  moreLines: (n: number) => string
  moreRefs: (n: number) => string
  lessMessage: string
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

const lines = (n: number) => digits(n, ',')
const lignes = (n: number) => digits(n, '\u202f')
const plural = (n: number, one: string, many: string) => `${lines(n)} ${n === 1 ? one : many}`
const pluriel = (n: number, un: string, plusieurs: string) => `${lignes(n)} ${n > 1 ? plusieurs : un}`

const named = (losses: Loss[]) => losses.map(l => `${l.name} (${l.commits})`).join(', ')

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

  branch: {
    menu: name => `Actions for ${name}`,
    switch: 'Switch to it',
    track: 'Get it locally',
    newBranch: 'New branch',
    create: 'Create',
    rename: 'Rename',
    copy: 'Copy name',
    delete: 'Delete',
    deleteRemote: 'Delete on the remote',
    anyway: 'Delete anyway',
    cancel: 'Cancel',
    working: 'Working…',
    name: 'Branch name',
    from: name => `New branch, starting from ${name}`,
    renameThis: name => `New name for ${name}`,
    remoteKeeps: 'New name. The branch on the remote keeps the old one.',
    badName: 'Git does not accept this name.',
    taken: name => `There is already a branch called ${name}.`,
    ask: (name, isOnRemote) => `Delete ${name}?${isOnRemote ? ' Nothing is deleted on the remote.' : ''}`,
    askRemote: name => `Delete ${name} for everyone? An open pull request from it would be closed.`,
    lost: (losses, areMany) =>
      areMany
        ? `These have commits that are on no other branch or tag: ${named(losses)}. Those of a branch that was squashed into another one are safe there. The others are lost.`
        : `${plural(losses[0]?.commits ?? 0, 'commit is', 'commits are')} on no other branch or tag. If this branch was squashed into another one, the changes are safe there. If not, they are lost.`,
    unsure: 'The remote could not be reached, so its copy is not counted.',
    floating: (n, hash) => `You are on no branch, and ${plural(n, 'commit', 'commits')} would be left behind. Make a branch at ${hash} first.`,
    isCurrent: 'You are on this branch. Switch to another one to delete it.',
    isDefault: 'The main branch of the remote cannot be deleted from here.',
    elsewhere: path => `In use in another worktree: ${path}`,
    claudeWorks: 'Claude is working in this folder. Switch once it is done.',
    isGone: 'Deleted on the remote',
    gone: n => `${plural(n, 'branch is', 'branches are')} gone from the remote.`,
    clean: 'Clean up',
    askGone: 'Delete here too?',
    askAnyway: 'Delete anyway?',
    names: (names, more) => `${names}${more > 0 ? `, and ${more} more` : ''}`,
    switched: name => `Now on ${name}`,
    created: name => `Branch ${name} created`,
    renamed: (from, to) => `${from} is now ${to}`,
    deleted: names => (names.length > 5 ? `${names.length} branches deleted` : `Deleted: ${names.join(', ')}`),
    moved: 'This branch moved meanwhile, so it was kept.',
    wereDeleted: n => `${plural(n, 'branch', 'branches')} deleted.`,
    restore: 'Restore',
    forget: 'OK',
    restored: names => (names.length > 5 ? `${names.length} branches are back` : `Back: ${names.join(', ')}`),
    stale: 'This branch changed on the remote. Refresh, then try again.',
  },

  uncommitted: 'Uncommitted changes',
  staged: 'staged',
  stagedCount: n => `${n} staged`,
  conflicts: n => plural(n, 'conflict', 'conflicts'),
  files: n => plural(n, 'file', 'files'),
  moreFiles: n => `and ${plural(n, 'more file', 'more files')}`,
  allFiles: n => `Show all ${plural(n, 'file', 'files')}`,
  showMoreFiles: 'Show more files',
  fewerFiles: 'Shorten the list',
  filesIn: folder => `Files in ${folder}`,
  wasNamed: path => `was ${path}`,
  lines,
  noFiles: 'No file changed',
  readingFiles: 'Reading files…',
  committedBy: name => `Committed by ${name}`,
  wholeMessage: 'Show the whole message',
  moreMessage: 'Show more of the message',
  moreLines: n => `and ${plural(n, 'more line', 'more lines')}`,
  moreRefs: n => `and ${plural(n, 'more branch or tag', 'more branches and tags')}`,
  lessMessage: 'Shorten the message',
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

  branch: {
    menu: name => `Actions sur ${name}`,
    switch: 'Basculer dessus',
    track: 'Récupérer en local',
    newBranch: 'Nouvelle branche',
    create: 'Créer',
    rename: 'Renommer',
    copy: 'Copier le nom',
    delete: 'Supprimer',
    deleteRemote: 'Supprimer à distance',
    anyway: 'Supprimer quand même',
    cancel: 'Annuler',
    working: 'En cours…',
    name: 'Nom de la branche',
    from: name => `Nouvelle branche, à partir de ${name}`,
    renameThis: name => `Nouveau nom pour ${name}`,
    remoteKeeps: 'Nouveau nom. La branche distante garde l’ancien.',
    badName: 'Git n’accepte pas ce nom.',
    taken: name => `Une branche s’appelle déjà ${name}.`,
    ask: (name, isOnRemote) => `Supprimer ${name} ?${isOnRemote ? ' Rien n’est supprimé à distance.' : ''}`,
    askRemote: name => `Supprimer ${name} pour tout le monde ? Une pull request ouverte depuis cette branche serait fermée.`,
    lost: (losses, areMany) =>
      areMany
        ? `Certaines ont des commits qui ne sont sur aucune autre branche ni aucun tag : ${named(losses)}. Ceux d’une branche fusionnée par squash sont à l’abri. Les autres sont perdus.`
        : `${pluriel(losses[0]?.commits ?? 0, 'commit n’est', 'commits ne sont')} sur aucune autre branche ni aucun tag. Si cette branche a été fusionnée par squash, les changements sont à l’abri. Sinon, ils sont perdus.`,
    unsure: 'Le dépôt distant n’a pas répondu : sa copie n’est pas comptée.',
    floating: (n, hash) => `Tu n’es sur aucune branche, et ${pluriel(n, 'commit serait abandonné', 'commits seraient abandonnés')}. Crée d’abord une branche sur ${hash}.`,
    isCurrent: 'Tu es sur cette branche. Bascule sur une autre pour la supprimer.',
    isDefault: 'La branche principale du dépôt distant ne se supprime pas d’ici.',
    elsewhere: path => `Utilisée dans un autre worktree : ${path}`,
    claudeWorks: 'Claude travaille dans ce dossier. Bascule quand il aura fini.',
    isGone: 'Supprimée à distance',
    gone: n => `${pluriel(n, 'branche n’existe', 'branches n’existent')} plus à distance.`,
    clean: 'Nettoyer',
    askGone: 'Supprimer aussi ici ?',
    askAnyway: 'Supprimer quand même ?',
    names: (names, more) => `${names}${more > 0 ? `, et ${more} de plus` : ''}`,
    switched: name => `Tu es sur ${name}`,
    created: name => `Branche ${name} créée`,
    renamed: (from, to) => `${from} s’appelle maintenant ${to}`,
    deleted: names => (names.length > 5 ? `${names.length} branches supprimées` : `Supprimé : ${names.join(', ')}`),
    moved: 'Cette branche a bougé entre-temps, elle est donc gardée.',
    wereDeleted: n => `${pluriel(n, 'branche supprimée', 'branches supprimées')}.`,
    restore: 'Restaurer',
    forget: 'OK',
    restored: names => (names.length > 5 ? `${names.length} branches sont revenues` : `De retour : ${names.join(', ')}`),
    stale: 'Cette branche a changé à distance. Actualise, puis réessaie.',
  },

  uncommitted: 'Modifications en cours',
  staged: 'indexé',
  stagedCount: n => pluriel(n, 'indexé', 'indexés'),
  conflicts: n => `${n} en conflit`,
  files: n => pluriel(n, 'fichier', 'fichiers'),
  moreFiles: n => `et ${pluriel(n, 'autre fichier', 'autres fichiers')}`,
  allFiles: n => `Voir les ${pluriel(n, 'fichier', 'fichiers')}`,
  showMoreFiles: 'Voir plus de fichiers',
  fewerFiles: 'Réduire la liste',
  filesIn: folder => `Fichiers de ${folder}`,
  wasNamed: path => `avant : ${path}`,
  lines: lignes,
  noFiles: 'Aucun fichier modifié',
  readingFiles: 'Lecture des fichiers…',
  committedBy: name => `Committé par ${name}`,
  wholeMessage: 'Voir tout le message',
  moreMessage: 'Voir la suite du message',
  moreLines: n => `et ${pluriel(n, 'autre ligne', 'autres lignes')}`,
  moreRefs: n => `et ${pluriel(n, 'autre branche ou tag', 'autres branches et tags')}`,
  lessMessage: 'Réduire le message',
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
