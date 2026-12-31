// Around the graph: the header, and the screens that take its place while something is chosen.
import type { RenderElement } from 'claude-code'

import type { BranchInfo, BranchMenu, Screen, GraphSettings, Snapshot, Watch } from '../types'
import { type BranchActs, goneOf } from './branch-acts'
import { branchMenu, deletedLine, goneLine } from './branch-menu'
import { chip, glyph, held, hit, type Kit, lit, mark, spacer, tools } from './parts'
import { type ChoiceKey, CHOICES, isToggle, SECTIONS } from './settings'
import type { Strings } from './strings'
import { colorOf, type IconName, toggle } from './svg'
import type { Surface } from './view'
import { cut } from './words'

/** One drawing holds so many: past it, the list is narrowed by typing. */
const BRANCHES_MAX = 150
const LINE = 28
const TITLE = 24
const GAP = 8
/** What may stand above the rows and is not counted: the header, what is said of deleted branches, the filter. */
const SLACK_PX = 400
/** What the header takes, with the gap under it. */
const HEADER_PX = 90
/** About what the header and the filter take above the rows. */
const ABOVE_PX = 130
const NOTICE_PX = 50
/** About what a branch and its menu take. */
export const MENU_PX = 210
/** Mid tone, for light and dark panels. */
const GONE_COLOR = '#c8761d'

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
  /** The height of the pane, in pixels. */
  bodyPx: number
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

/** A button that says what is chosen, and opens the menu that changes it. */
function opener(kit: Kit, key: string, label: string, name: IconName, text: string, isOpen: boolean, press: () => unknown) {
  const { Box, Button, Text } = kit
  return (
    <Button key={key} plain label={label} onPress={() => press()}>
      <Box alignItems="center" gap="xs" paddingX="xs" paddingY={0} height={1.4} {...lit(isOpen, 'selectionBg')}>
        {glyph(kit, name)}
        <Text weight="medium" size="footnote" wrap="truncate-end">
          {text}
        </Text>
        {glyph(kit, isOpen ? 'chevronUp' : 'chevron', undefined, 12)}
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
        {opener(kit, 'branches', t.branchButton(shown), filter === 'all' ? 'all' : 'branch', cut(shown, isNarrow ? 26 : 40), m.screen === 'branches', () => acts.show(m.screen === 'branches' ? 'graph' : 'branches'))}
        <Box flexGrow={1} justifyContent="flex-end">
          <Input key="search" placeholder={t.search} value={m.found} onInput={value => acts.search(value)} onSubmit={value => acts.search(value)} />
        </Box>
      </Box>
    </Box>
  )
}

const branchesOf = (s: Snapshot, query: string, isWithRemotes: boolean): BranchInfo[] =>
  s.branches.filter(b => (isWithRemotes || !b.isRemote) && b.name.toLowerCase().includes(query.trim().toLowerCase())).slice(0, BRANCHES_MAX)

/** Where each branch stands in the list, in pixels. What is drawn takes these heights and no other: a menu is laid by them. */
function placesOf(listed: BranchInfo[], query: string): { tops: Map<string, number>; height: number } {
  const tops = new Map<string, number>()
  let y = query.trim() ? 0 : 2 * LINE + GAP
  for (const isRemote of [false, true]) {
    const rows = listed.filter(b => b.isRemote === isRemote)
    if (rows.length === 0) continue
    y += TITLE
    for (const b of rows) {
      tops.set(b.full, y)
      y += LINE
    }
    y += GAP
  }
  return { tops, height: y }
}

/** About how far down the pane a branch is, in pixels. */
export function branchTop(s: Snapshot, query: string, isWithRemotes: boolean, full: string): number | null {
  const top = placesOf(branchesOf(s, query, isWithRemotes), query).tops.get(full)
  return top === undefined ? null : top + ABOVE_PX + (goneOf(s).length > 0 ? NOTICE_PX : 0)
}

/**
 * A menu laid over the graph, which stays in sight around it: `under` is that graph. Rows and not a menu of
 * the app: it rebuilds an open one, back at its top, each time the pane redraws.
 */
export function branchList(kit: Kit, m: HeaderModel, near: { from: number; to: number }, s: Snapshot, acts: HeaderActs, under: RenderElement | null) {
  const { Box, Button, Input, Text } = kit
  const { t } = m
  const filter = filterOf(m)
  const query = m.query.trim()
  const open = s.branches.find(b => b.full === m.menu?.of)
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
      {/* As with any menu, a press beside the open one only closes it. */}
      {hit(kit, `branch:${value}`, text, LINE, () => (open ? acts.branch.close() : acts.filter(value)))}
    </Box>
  )
  /** The row chooses what the graph shows; the button at its end opens what can be done to the branch. */
  const line = (b: BranchInfo) => (
    <Box alignItems="center" gap="xs">
      {row(b.full, b.isRemote ? 'cloud' : 'branch', b.name)}
      {b.isGone ? mark(kit, b.full, 'cloudOff', t.branch.isGone, GONE_COLOR) : null}
      <Button key={`menu:${b.full}`} plain label={t.branch.menu(b.name)} onPress={() => acts.branch.toggle(b.full)}>
        <Box alignItems="center" justifyContent="center" padding={0} width={3.4} height={held(LINE - 2)} {...lit(b === open, 'selectionBg')}>
          {glyph(kit, 'more')}
        </Box>
      </Button>
    </Box>
  )
  const listed = branchesOf(s, query, m.settings.remotes)
  const more = s.branches.filter(b => (m.settings.remotes || !b.isRemote) && b.name.toLowerCase().includes(query.toLowerCase())).length - listed.length
  const { tops, height } = placesOf(listed, query)
  const isNear = (b: BranchInfo) => {
    const top = tops.get(b.full) ?? 0
    return b === open || (top > near.from - SLACK_PX && top < near.to)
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
        <Box paddingX="xs" alignItems="center" height={held(TITLE)}>
          <Text size="caption" dimColor>
            {title}
          </Text>
        </Box>
        {drawn(rows)}
        <Box minHeight={held(GAP)} />
      </Box>
    )
  }
  const at = open && tops.get(open.full)
  const columns = Math.min(m.columns - (m.columns < 56 ? 4 : 10), 60)
  return (
    <Box flexDirection="column" minHeight={held(Math.max(0, m.bodyPx - HEADER_PX))}>
      {under ? (
        <Box position="absolute" top={0} left={0} right={0} bottom={0} overflow="hidden" flexDirection="column">
          {under}
        </Box>
      ) : null}
      <Box key="branches-card" flexDirection="column" gap="xs" width={columns} borderStyle="round" borderColor="promptBorder" paddingX="xs" paddingY="xs" backgroundColor="userMessageBackground">
        {/* What is laid over something else must hold something laid itself, or the app paints it under. */}
        <Box position="absolute" />
        {goneLine(kit, t, m.menu, s, acts.branch, columns)}
        {deletedLine(kit, t, m.deleted, acts.branch, columns)}
        <Input key="narrow" placeholder={t.filterBranches} onInput={value => acts.narrow(value)} onSubmit={value => acts.narrow(value)} />
        <Box flexDirection="column">
          {query ? null : (
            <Box flexDirection="column">
              {row('all', 'all', t.allBranches)}
              {row('head', 'branch', 'HEAD', headName(s, t))}
              <Box minHeight={held(GAP)} />
            </Box>
          )}
          {group(t.local, false)}
          {group(t.remote, true)}
          {m.menu && open && at !== undefined ? branchMenu(kit, t, m.menu, open, s, acts.branch, acts.copyText, { at, row: LINE, height, columns: columns - 3 }) : null}
        </Box>
        {listed.length === 0 ? <Text dimColor>{t.noBranch}</Text> : null}
        {more > 0 ? <Text dimColor>{t.moreBranches(more)}</Text> : null}
      </Box>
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
