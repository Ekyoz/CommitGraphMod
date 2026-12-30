// Around the graph: the header, and the screens that take its place while something is chosen.
import type { RenderElement } from 'claude-code'

import type { Screen, GraphSettings, Snapshot, Watch } from '../types'
import { chip, glyph, held, hit, type Kit, spacer } from './parts'
import { type ChoiceKey, CHOICES, isToggle, SECTIONS } from './settings'
import type { Strings } from './strings'
import { colorOf, type IconName, toggle } from './svg'
import { cut } from './words'

/** One drawing holds so many: past it, the list is narrowed by typing. */
const BRANCHES_MAX = 150
const LINE = 28

export type HeaderModel = {
  snapshot: Snapshot | null
  watch: Watch
  settings: GraphSettings
  t: Strings
  screen: Screen
  query: string
  found: string
  isFetching: boolean
  columns: number
}

export type HeaderActs = {
  show: (screen: Screen) => Promise<unknown>
  goToHead: () => Promise<unknown>
  fetch: () => Promise<unknown>
  search: (query: string) => void
  narrow: (query: string) => void
  filter: (value: string) => Promise<unknown>
  chooseFolder: () => Promise<unknown>
  followSession: () => Promise<unknown>
  openPath: (path: string) => void
  set: <K extends keyof GraphSettings>(key: K, value: GraphSettings[K]) => Promise<unknown>
  reset: () => Promise<unknown>
}

const filterOf = (m: Pick<HeaderModel, 'watch' | 'settings'>) => m.watch.filter ?? m.settings.view

function headName(s: Snapshot, t: Strings): string {
  return s.branch.name ?? t.detached((s.branch.oid ?? '').slice(0, 7))
}

/** A button that says what is chosen, and opens the screen that changes it. */
function opener(kit: Kit, key: string, label: string, name: IconName, text: string, press: () => unknown, isStrong = false) {
  const { Box, Button, Text } = kit
  return (
    <Button key={key} plain label={label} onPress={() => press()}>
      <Box alignItems="center" gap="xs" paddingX="xs" height={1.4}>
        {glyph(kit, name)}
        <Text weight={isStrong ? 'semibold' : 'medium'} size={isStrong ? undefined : 'footnote'} wrap="truncate-end">
          {text}
        </Text>
        {glyph(kit, 'chevron', undefined, 12)}
      </Box>
    </Button>
  )
}

export function header(kit: Kit, m: HeaderModel, acts: HeaderActs) {
  const { Box, Button, Input, Text } = kit
  const { snapshot: s, t } = m
  const isNarrow = m.columns < 56
  const filter = filterOf(m)
  const shown = filter === 'all' ? t.allBranches : filter === 'head' ? 'HEAD' : (s?.branches.find(b => b.full === filter)?.name ?? t.allBranches)
  const turn = (screen: Screen) => () => acts.show(m.screen === screen ? 'graph' : screen)
  return (
    <Box flexDirection="column" gap="xs">
      <Box alignItems="center" gap="xs">
        <Box flexShrink={0}>{opener(kit, 'repo', t.repoButton(s?.name ?? ''), 'repo', cut(s?.name ?? t.repoTitle, isNarrow ? 16 : 32), turn('repo'), true)}</Box>
        {s ? (
          <Box flexShrink={0}>
            {chip(kit, 'on', cut(headName(s, t), isNarrow ? 18 : 36), colorOf(m.settings.colors, 0), { icon: 'branch', isStrong: true })}
            {hit(kit, 'head', t.goToHead, 18, acts.goToHead)}
          </Box>
        ) : null}
        {s && s.branch.ahead > 0 ? (
          <Text size="footnote" color="success" tabular>
            ↑{s.branch.ahead}
          </Text>
        ) : null}
        {s && s.branch.behind > 0 ? (
          <Text size="footnote" color="warning" tabular>
            ↓{s.branch.behind}
          </Text>
        ) : null}
        <Box flexGrow={1} />
        {s ? (
          <Button key="fetch" onPress={() => acts.fetch()}>
            {m.isFetching ? t.fetching : t.fetch}
          </Button>
        ) : null}
        <Button key="settings" plain label={t.settingsButton} onPress={() => acts.show('settings')}>
          <Box alignItems="center" justifyContent="center" paddingX="xs" height={1.4}>
            {glyph(kit, 'sliders', undefined, 16)}
          </Box>
        </Button>
      </Box>
      {s && m.screen !== 'repo' ? (
        <Box flexWrap="wrap" alignItems="center" gap="xs">
          {opener(kit, 'branches', t.branchButton(shown), filter === 'all' ? 'all' : 'branch', cut(shown, isNarrow ? 26 : 40), turn('branches'))}
          {m.screen === 'branches' ? (
            <Input key="narrow" placeholder={t.filterBranches} onInput={value => acts.narrow(value)} onSubmit={value => acts.narrow(value)} />
          ) : (
            <Input key="search" placeholder={t.search} value={m.found} onInput={value => acts.search(value)} onSubmit={value => acts.search(value)} />
          )}
        </Box>
      ) : null}
    </Box>
  )
}

/** Rows and not a menu: the app rebuilds an open menu, back at its top, each time the pane redraws. */
export function branchList(kit: Kit, m: HeaderModel, s: Snapshot, acts: HeaderActs) {
  const { Box, Text } = kit
  const { t } = m
  const filter = filterOf(m)
  const query = m.query.trim().toLowerCase()
  const row = (value: string, name: IconName, text: string, aside = '') => (
    <Box key={`line:${value}`} alignItems="center" gap="xs" paddingX="xs" minHeight={held(LINE)} backgroundColor={value === filter ? 'selectionBg' : undefined}>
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
  const found = s.branches.filter(b => (m.settings.remotes || !b.isRemote) && b.name.toLowerCase().includes(query))
  const listed = found.slice(0, BRANCHES_MAX)
  const group = (title: string, isRemote: boolean) => {
    const rows = listed.filter(b => b.isRemote === isRemote)
    return rows.length === 0 ? null : (
      <Box flexDirection="column">
        <Box paddingX="xs">
          <Text size="caption" dimColor>
            {title}
          </Text>
        </Box>
        {rows.map(b => row(b.full, isRemote ? 'cloud' : 'branch', b.name))}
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
      {group(t.local, false)}
      {group(t.remote, true)}
      {found.length === 0 ? <Text dimColor>{t.noBranch}</Text> : null}
      {found.length > listed.length ? <Text dimColor>{t.moreBranches(found.length - listed.length)}</Text> : null}
    </Box>
  )
}

/** Which repo is shown: the session's own, unless another folder is given. */
export function repoScreen(kit: Kit, m: HeaderModel, acts: HeaderActs) {
  const { Box, Button, Input, Text } = kit
  const { t } = m
  const isPicked = m.watch.picked !== null
  return (
    <Box flexDirection="column" gap="sm">
      <Box flexDirection="column">
        {m.snapshot || m.watch.error ? null : <Text>{t.noRepo}</Text>}
        <Text size="footnote" dimColor>
          {m.snapshot?.root ?? m.watch.folder ?? ''}
        </Text>
        {m.snapshot ? (
          <Text size="caption" dimColor>
            {isPicked ? t.repoPicked : t.repoFollows}
          </Text>
        ) : null}
      </Box>
      <Box flexWrap="wrap" gap="xs">
        <Button key="folder" onPress={() => acts.chooseFolder()}>
          {t.chooseFolder}
        </Button>
        {isPicked ? (
          <Button key="follow" onPress={() => acts.followSession()}>
            {t.followSession}
          </Button>
        ) : null}
      </Box>
      <Input key="path" placeholder={t.path} submitLabel={t.open} onSubmit={value => acts.openPath(value)} />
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
        <Button key="done" onPress={() => acts.show('graph')}>
          {t.done}
        </Button>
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
