// What the person can set: each choice, its values, and what holds until they choose.
import type { GraphSettings } from '../types'

export type ToggleKey = { [K in keyof GraphSettings]: GraphSettings[K] extends boolean ? K : never }[keyof GraphSettings]
export type ChoiceKey = Exclude<keyof GraphSettings, ToggleKey>

export const DEFAULTS: GraphSettings = {
  language: 'en',
  autoOpen: true,
  promptButton: true,
  refresh: '2',
  autoFetch: 'off',
  view: 'all',
  order: 'date',
  rowHeight: 'normal',
  lines: 'curved',
  colors: 'vivid',
  remotes: true,
  tags: true,
  worktree: true,
  avatars: true,
  author: 'auto',
  hash: 'auto',
  dates: 'relative',
  context: '3',
}

/** The values of each choice, in the order they are offered. */
export const CHOICES: { [K in ChoiceKey]: readonly GraphSettings[K][] } = {
  language: ['en', 'fr'],
  refresh: ['1', '2', '5', '15'],
  autoFetch: ['off', '5', '15', '60'],
  view: ['all', 'head'],
  order: ['date', 'topo'],
  rowHeight: ['compact', 'normal', 'roomy'],
  lines: ['curved', 'angular'],
  colors: ['vivid', 'soft', 'mono'],
  author: ['auto', 'always', 'never'],
  hash: ['auto', 'always', 'never'],
  dates: ['relative', 'absolute'],
  context: ['3', '10', '25'],
}

export const SECTIONS = [
  { name: 'general', keys: ['language', 'autoOpen', 'promptButton', 'refresh', 'autoFetch'] },
  { name: 'graph', keys: ['view', 'order', 'rowHeight', 'lines', 'colors'] },
  { name: 'shown', keys: ['remotes', 'tags', 'worktree', 'avatars', 'author', 'hash', 'dates'] },
  { name: 'diff', keys: ['context'] },
] as const satisfies readonly { name: string; keys: readonly (keyof GraphSettings)[] }[]

export const isToggle = (key: keyof GraphSettings): key is ToggleKey => typeof DEFAULTS[key] === 'boolean'

/** What was stored, less what this version does not know. */
export function settingsOf(stored: unknown): GraphSettings {
  const given = (typeof stored === 'object' && stored !== null ? stored : {}) as Record<string, unknown>
  const kept = Object.entries(given).filter(([key, value]) => {
    if (!Object.hasOwn(DEFAULTS, key)) return false
    return isToggle(key as keyof GraphSettings) ? typeof value === 'boolean' : (CHOICES[key as ChoiceKey] as readonly unknown[]).includes(value)
  })
  return { ...DEFAULTS, ...Object.fromEntries(kept) }
}

export const ROW_PX: Record<GraphSettings['rowHeight'], number> = { compact: 22, normal: 26, roomy: 32 }
