// Around the graph: the header, and the screens that take its place while something is chosen.
import type { RenderElement } from 'claude-code'

import type { BranchInfo, BranchMenu, Screen, GraphSettings, Snapshot, Watch } from '../types'
import { type BranchActs, goneOf } from './branch-acts'
import { branchMenu, deletedLine, goneLine } from './branch-menu'
import { chip, glyph, held, hit, type Kit, spacer, tools } from './parts'
import { type ChoiceKey, CHOICES, isToggle, SECTIONS } from './settings'
import type { Strings } from './strings'
import { colorOf, type IconName, toggle } from './svg'
import type { Surface } from './view'
import { cut } from './words'

/** One drawing holds so many: past it, the list is narrowed by typing. */
const BRANCHES_MAX = 150
const LINE = 28
/** What may stand above the rows and is not counted: the header, the titles, the actions of a branch. */
const SLACK_PX = 400
/** About what a branch and its unfolded actions take. */
export const MENU_PX = 170

export type HeaderModel = {
  snapshot: Snapshot | null
  watch: Watch
  settings: GraphSettings
  t: Strings
  screen: Screen
  query: string
  menu: BranchMenu | null
  deleted: BranchInfo[]
  found: string
  isFetching: boolean
  columns: number
}

export type HeaderActs = {
  show: (screen: Screen) => Promise<unknown>
  goToHead: () => Promise<unknown>
  refresh: () => Promise<unknown>
  search: (query: string) => void
  narrow: (query: string) => void
  filter: (value: string) => Promise<unknown>
  set: <K extends keyof GraphSettings>(key: K, value: GraphSettings[K]) => Promise<unknown>
  reset: () => Promise<unknown>
  branch: BranchActs
  copyText: (text: string, surface: Surface) => Promise<unknown>
}

const filterOf = (m: Pick<HeaderModel, 'watch' | 'settings'>) => m.watch.filter ?? m.settings.view

function headName(s: Snapshot, t: Strings): string {
  return s.branch.name ?? t.detached((s.branch.oid ?? '').slice(0, 7))
}

/** A button that says what is chosen, and opens the screen that changes it. */
function opener(kit: Kit, key: string, label: string, name: IconName, text: string, press: () => unknown) {
  const { Box, Button, Text } = kit
  return (
    <Button key={key} plain label={label} onPress={() => press()}>
      <Box alignItems="center" gap="xs" paddingX="xs" height={1.4}>
        {glyph(kit, name)}
        <Text weight="medium" size="footnote" wrap="truncate-end">
          {text}
        </Text>
        {glyph(kit, 'chevron', undefined, 12)}
      </Box>
    </Button>
  )
}

export function header(kit: Kit, m: HeaderModel, s: Snapshot, acts: HeaderActs) {
  const { Box, Input, Text } = kit
  const { t } = m
  const isNarrow = m.columns < 56
  const filter = filterOf(m)
  const shown = filter === 'all' ? t.allBranches : filter === 'head' ? 'HEAD' : (s.branches.find(b => b.full === filter)?.name ?? t.allBranches)
  return (
    <Box flexDirection="column" gap="xs">
      <Box alignItems="center" gap="xs">
        <Box flexShrink={0}>
          {chip(kit, 'on', cut(headName(s, t), isNarrow ? 26 : 44), colorOf(m.settings.colors, 0), { icon: 'branch', isStrong: true })}
          {hit(kit, 'head', t.goToHead, 18, acts.goToHead)}
        </Box>
        {s.branch.ahead > 0 ? (
          <Text size="footnote" color="success" tabular>
            ↑{s.branch.ahead}
          </Text>
        ) : null}
        {s.branch.behind > 0 ? (
          <Text size="footnote" color="warning" tabular>
            ↓{s.branch.behind}
          </Text>
        ) : null}
        <Box flexGrow={1} />
        {tools(kit, [
          { key: 'refresh', name: 'refresh', label: m.isFetching ? t.refreshing : t.refresh, press: () => acts.refresh(), isTurning: m.isFetching },
          { key: 'settings', name: 'sliders', label: t.settingsButton, press: () => acts.show('settings') },
        ])}
      </Box>
      <Box flexWrap="wrap" alignItems="center" gap="xs">
        {opener(kit, 'branches', t.branchButton(shown), filter === 'all' ? 'all' : 'branch', cut(shown, isNarrow ? 26 : 40), () => acts.show(m.screen === 'branches' ? 'graph' : 'branches'))}
        <Box flexGrow={1} justifyContent="flex-end">
          {m.screen === 'branches' ? (
            <Input key="narrow" placeholder={t.filterBranches} onInput={value => acts.narrow(value)} onSubmit={value => acts.narrow(value)} />
          ) : (
            <Input key="search" placeholder={t.search} value={m.found} onInput={value => acts.search(value)} onSubmit={value => acts.search(value)} />
          )}
        </Box>
      </Box>
    </Box>
  )
}

const branchesOf = (s: Snapshot, query: string, isWithRemotes: boolean): BranchInfo[] =>
  s.branches.filter(b => (isWithRemotes || !b.isRemote) && b.name.toLowerCase().includes(query.trim().toLowerCase()))

/** About how far down the list a branch is, in pixels. */
export function branchTop(s: Snapshot, query: string, isWithRemotes: boolean, full: string): number | null {
  const n = branchesOf(s, query, isWithRemotes).findIndex(b => b.full === full)
  if (n < 0 || n >= BRANCHES_MAX) return null
  const above = query.trim() ? 110 : goneOf(s).length > 0 ? 220 : 170
  return above + (full.startsWith('refs/remotes/') ? 30 : 0) + n * LINE
}

/** Rows and not a menu: the app rebuilds an open menu, back at its top, each time the pane redraws. */
export function branchList(kit: Kit, m: HeaderModel, near: { from: number; to: number }, s: Snapshot, acts: HeaderActs) {
  const { Box, Button, Text } = kit
  const { t } = m
  const filter = filterOf(m)
  const query = m.query.trim().toLowerCase()
  const row = (value: string, name: IconName, text: string, aside = '') => (
    <Box key={`line:${value}`} flexGrow={1} flexShrink={1} overflow="hidden" alignItems="center" gap="xs" paddingX="xs" minHeight={held(LINE)} backgroundColor={value === filter ? 'selectionBg' : undefined}>
      {spacer(kit, 1, LINE)}
      {glyph(kit, name)}
      <Box flexGrow={1} flexShrink={1} overflow="hidden" gap="xs" alignItems="center">
        <Text size="footnote" weight={value === filter ? 'semibold' : undefined} wrap="truncate-end">
          {text}
        </Text>
        {aside ? (
          <Text size="caption" dimColor wrap="truncate-end">
            {aside}
          </Text>
        ) : null}
      </Box>
      {value === filter ? glyph(kit, 'check') : null}
      {hit(kit, `branch:${value}`, text, LINE, () => acts.filter(value))}
    </Box>
  )
  /** The row chooses what the graph shows; the button at its end unfolds what can be done to the branch. */
  const line = (b: BranchInfo) => (
    <Box flexDirection="column">
      <Box alignItems="center" gap="xs">
        {row(b.full, b.isRemote ? 'cloud' : 'branch', b.name, b.isGone ? t.branch.isGone : '')}
        <Button key={`menu:${b.full}`} plain label={t.branch.menu(b.name)} onPress={() => acts.branch.toggle(b.full)}>
          <Box alignItems="center" justifyContent="center" width={3.4} height={held(LINE - 2)}>
            {glyph(kit, m.menu?.of === b.full ? 'close' : 'more')}
          </Box>
        </Button>
      </Box>
      {m.menu?.of === b.full ? branchMenu(kit, t, m.menu, b, s, acts.branch, acts.copyText) : null}
    </Box>
  )
  const found = branchesOf(s, m.query, m.settings.remotes)
  const listed = found.slice(0, BRANCHES_MAX)
  const isNear = (b: BranchInfo) => {
    const top = listed.indexOf(b) * LINE
    return b.full === m.menu?.of || (top > near.from - SLACK_PX && top < near.to)
  }
  /** All of the rows would be more than the app takes: those far from the screen are only their height. */
  const drawn = (rows: BranchInfo[]) => {
    const parts: (RenderElement | number)[] = []
    for (const b of rows) {
      const last = parts.at(-1)
      if (isNear(b)) parts.push(line(b))
      else if (typeof last === 'number') parts[parts.length - 1] = last + LINE
      else parts.push(LINE)
    }
    return parts.map(part => (typeof part === 'number' ? <Box minHeight={held(part)} /> : part))
  }
  const group = (title: string, isRemote: boolean) => {
    const rows = listed.filter(b => b.isRemote === isRemote)
    return rows.length === 0 ? null : (
      <Box flexDirection="column">
        <Box paddingX="xs">
          <Text size="caption" dimColor>
            {title}
          </Text>
        </Box>
        {drawn(rows)}
      </Box>
    )
  }
  return (
    <Box flexDirection="column" gap="sm">
      {query ? null : (
        <Box flexDirection="column">
          {row('all', 'all', t.allBranches)}
          {row('head', 'branch', 'HEAD', headName(s, t))}
        </Box>
      )}
      {deletedLine(kit, t, m.deleted, acts.branch)}
      {query ? null : goneLine(kit, t, m.menu, s, acts.branch)}
      {group(t.local, false)}
      {group(t.remote, true)}
      {found.length === 0 ? <Text dimColor>{t.noBranch}</Text> : null}
      {found.length > listed.length ? <Text dimColor>{t.moreBranches(found.length - listed.length)}</Text> : null}
    </Box>
  )
}

export function settingsScreen(kit: Kit, settings: GraphSettings, t: Strings, acts: Pick<HeaderActs, 'show' | 'set' | 'reset'>): RenderElement {
  const { Box, Button, Select, Svg, Text } = kit
  const named = (key: keyof GraphSettings) => (
    <Box flexDirection="column" flexGrow={1} flexShrink={1}>
      <Text size="footnote">{t.labels[key]}</Text>
      {t.hints[key] ? (
        <Text size="caption" dimColor>
          {t.hints[key]}
        </Text>
      ) : null}
    </Box>
  )
  const choice = <K extends ChoiceKey>(key: K) => (
    <Select
      key={`set:${key}`}
      value={settings[key]}
      options={CHOICES[key].map(value => ({ value, label: t.options[key][value] }))}
      onSelect={value => acts.set(key, value as GraphSettings[K])}
    />
  )
  return (
    <Box flexDirection="column" gap="md">
      <Box alignItems="center" gap="xs">
        <Text weight="semibold">{t.settings}</Text>
        <Box flexGrow={1} />
        {tools(kit, [{ key: 'close', name: 'close', label: t.close, press: () => acts.show('graph') }])}
      </Box>
      {SECTIONS.map(section => (
        <Box flexDirection="column" gap="xs">
          <Text size="caption" weight="semibold" dimColor>
            {t.sections[section.name]}
          </Text>
          {section.keys.map(key => (
            <Box alignItems="center" gap="sm" minHeight={1.7}>
              {named(key)}
              {isToggle(key) ? (
                <Button key={`set:${key}`} plain label={`${t.labels[key]}: ${settings[key] ? t.on : t.off}`} onPress={() => acts.set(key, !settings[key])}>
                  <Svg source={toggle(settings[key])} alt="" width={30} height={18} />
                </Button>
              ) : (
                choice(key)
              )}
            </Box>
          ))}
        </Box>
      ))}
      <Box>
        <Button key="reset" onPress={() => acts.reset()}>
          {t.reset}
        </Button>
      </Box>
    </Box>
  )
}
