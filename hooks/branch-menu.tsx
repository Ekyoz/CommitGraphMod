// What can be done to a branch: a menu that floats over the list, then the name to type or the question to answer.
import type { RenderElement } from 'claude-code'

import type { BranchInfo, BranchMenu, Snapshot } from '../types'
import { type BranchActs, GONE, goneOf, isCurrent, isFree } from './branch-acts'
import { glyph, held, hit, type Kit, type PressArgument, tools } from './parts'
import type { Strings } from './strings'
import type { IconName } from './svg'
import type { Surface } from './view'

/** Names listed in a question before the rest is only counted. */
const NAMED = 6
/** A button of the app, with its margins. */
const BUTTON_PX = 28
const ITEM_PX = 28
/** A line with a button and its margins, so that it keeps its height when the button goes. */
const STRIP_PX = 44
/** Under this, two buttons with their words leave no room for the sentence beside them. */
const WORDS_COLUMNS = 36
/** What reads as a danger on light and dark panels alike. */
const DANGER = '#e5484d'

type Press = (e: PressArgument) => unknown

const button = ({ Button }: Kit, key: string, label: string, press: Press) => (
  <Button key={`act:${key}`} onPress={async e => press(e)}>
    {label}
  </Button>
)

/** What is started can no longer be stopped, so nothing is left to press. */
function buttons(kit: Kit, t: Strings, m: BranchMenu, list: RenderElement[]) {
  const { Box, Text } = kit
  return (
    <Box flexWrap="wrap" alignItems="center" gap="xs" minHeight={held(BUTTON_PX)}>
      {m.isBusy ? (
        <Text size="footnote" dimColor>
          {t.branch.working}
        </Text>
      ) : (
        list
      )}
    </Box>
  )
}

function question(kit: Kit, t: Strings, m: BranchMenu, ask: string, acts: BranchActs) {
  const { Box, Text } = kit
  const words = t.branch
  return (
    <Box flexDirection="column" gap="xs">
      <Text size="footnote">{m.step === 'lost' ? words.lost(m.lost, false) : ask}</Text>
      {problem(kit, m)}
      {buttons(kit, t, m, [
        m.step === 'lost' ? button(kit, 'anyway', words.anyway, () => acts.yes()) : button(kit, 'yes', words.delete, () => acts.yes()),
        button(kit, 'cancel', words.cancel, () => acts.toActions()),
      ])}
    </Box>
  )
}

const problem = ({ Text }: Kit, m: BranchMenu) =>
  m.problem ? (
    <Text size="footnote" color="error">
      {m.problem}
    </Text>
  ) : null

function item(kit: Kit, key: string, name: IconName, label: string, press: Press, isDanger = false) {
  const { Box, Text } = kit
  return (
    <Box key={`item:${key}`} alignItems="center" gap="sm" paddingX="sm" minHeight={held(ITEM_PX)}>
      {glyph(kit, name, isDanger ? DANGER : undefined)}
      <Text size="footnote" color={isDanger ? DANGER : undefined} wrap="truncate-end">
        {label}
      </Text>
      {hit(kit, `act:${key}`, label, ITEM_PX, press)}
    </Box>
  )
}

/** `at` is where its row stands in the list, in pixels, and `height` what the list takes: over a row, it is held by its foot. */
export function branchMenu(
  kit: Kit,
  t: Strings,
  m: BranchMenu,
  b: BranchInfo,
  s: Snapshot,
  acts: BranchActs,
  copy: (text: string, surface: Surface) => Promise<unknown>,
  { at, row, height, columns }: { at: number; row: number; height: number; columns: number },
) {
  const { Box, Input, Text } = kit
  const words = t.branch
  const note = (text: string) => (
    <Text size="caption" dimColor>
      {text}
    </Text>
  )
  const isList = m.step === 'actions'
  const actions = () => {
    const isHere = isCurrent(b, s)
    const isTwinned = s.branches.some(x => !x.isRemote && x.name === b.name.slice(b.name.indexOf('/') + 1))
    const why = isHere ? words.isCurrent : b.worktree ? words.elsewhere(b.worktree) : b.isDefault ? words.isDefault : null
    if (m.isBusy) return [<Box paddingX="sm" alignItems="center" minHeight={held(ITEM_PX)}>{note(words.working)}</Box>]
    return [
      b.isRemote || !isFree(b, s) ? null : item(kit, 'switch', 'switch', words.switch, () => acts.switchTo(b)),
      b.isRemote && !isTwinned ? item(kit, 'track', 'track', words.track, () => acts.track(b)) : null,
      item(kit, 'create', 'plus', words.newBranch, () => acts.ask('create', b)),
      b.isRemote ? null : item(kit, 'rename', 'pencil', words.rename, () => acts.ask('rename', b)),
      item(kit, 'copy', 'copy', words.copy, async press => {
        await copy(b.name, press.surface)
        await acts.close()
      }),
      isFree(b, s) ? <Box minHeight={held(1)} marginY={held(4)} backgroundColor="promptBorder" /> : null,
      isFree(b, s) ? item(kit, 'delete', 'trash', b.isRemote ? words.deleteRemote : words.delete, () => acts.askDelete(b.full, [b]), true) : null,
      why || m.problem ? (
        <Box flexDirection="column" paddingX="sm" paddingY={held(4)}>
          {why ? note(why) : null}
          {problem(kit, m)}
        </Box>
      ) : null,
    ].filter(part => part !== null)
  }
  const body = () => {
    if (isList) return actions()
    if (m.step === 'delete' || m.step === 'lost') {
      return question(kit, t, m, b.isRemote ? words.askRemote(b.name) : words.ask(b.name, b.upstream !== null && !b.isGone), acts)
    }
    const isNew = m.step === 'create'
    return (
      <Box flexDirection="column" gap="xs">
        {note(isNew ? words.from(b.name) : b.upstream && !b.isGone ? words.remoteKeeps : words.renameThis(b.name))}
        {buttons(kit, t, m, [
          // The app draws the button that submits, with this label.
          <Input
            key="act:name"
            value={m.name}
            placeholder={words.name}
            submitLabel={isNew ? words.create : words.rename}
            autoFocus
            onSubmit={text => void acts.submit(text)}
          />,
          button(kit, 'cancel', words.cancel, () => acts.toActions()),
        ])}
        {problem(kit, m)}
      </Box>
    )
  }
  return (
    <Box
      key="menu"
      position="absolute"
      right={0}
      top={m.isUp ? undefined : held(at + row)}
      bottom={m.isUp ? held(height - at) : undefined}
      width={Math.min(isList ? 28 : 46, columns)}
      flexDirection="column"
      borderStyle="round"
      borderColor="promptBorder"
      paddingX={isList ? held(4) : 'sm'}
      paddingY={isList ? held(4) : 'sm'}
      backgroundColor="userMessageBackgroundHover"
    >
      {body()}
    </Box>
  )
}

type Strip = {
  key: string
  name: IconName
  says: string
  /** What there is to press, each with the icon it takes when words have no room. */
  presses: { key: string; name: IconName; label: string; press: Press }[]
  details?: string
  menu?: BranchMenu | null
}

/** A line at the head of the list: what it says, its buttons at the right end whatever it says, and the details under it. */
function strip(kit: Kit, t: Strings, columns: number, { key, name, says, presses, details, menu: m }: Strip) {
  const { Box, Text } = kit
  return (
    <Box key={key} flexDirection="column" paddingX="xs" paddingY="xs" backgroundColor="userMessageBackgroundHover">
      <Box key={`${key}:line`} alignItems="center" gap="xs" minHeight={held(STRIP_PX)}>
        {glyph(kit, name)}
        <Box flexGrow={1} flexShrink={1}>
          <Text size="footnote">{says}</Text>
        </Box>
        <Box flexShrink={0} alignItems="center" gap="xs">
          {m?.isBusy ? (
            <Text size="footnote" dimColor>
              {t.branch.working}
            </Text>
          ) : presses.length > 1 && columns < WORDS_COLUMNS ? (
            tools(kit, presses.map(p => ({ ...p, key: `act:${p.key}`, press: async e => void (await p.press(e)) })), true)
          ) : (
            presses.map(p => button(kit, p.key, p.label, p.press))
          )}
        </Box>
      </Box>
      {details ? (
        <Text size="footnote" dimColor={m?.step !== 'lost'}>
          {details}
        </Text>
      ) : null}
      {m ? problem(kit, m) : null}
    </Box>
  )
}

/** The local branches left behind by a delete on the remote, and the button that deletes them all. */
export function goneLine(kit: Kit, t: Strings, m: BranchMenu | null, s: Snapshot, acts: BranchActs, columns: number) {
  const words = t.branch
  const gone = goneOf(s)
  if (gone.length === 0) return null
  const menu = m?.of === GONE ? m : null
  const line = { key: 'gone', name: 'cloudOff', menu } as const
  if (menu?.step !== 'delete' && menu?.step !== 'lost') {
    const presses: Strip['presses'] = [{ key: 'clean', name: 'trash', label: words.clean, press: () => acts.askDelete(GONE, gone) }]
    return strip(kit, t, columns, { ...line, says: words.gone(gone.length), presses })
  }
  const isLost = menu.step === 'lost'
  const names = menu.targets.map(b => b.name)
  return strip(kit, t, columns, {
    ...line,
    says: isLost ? words.askAnyway : words.askGone,
    presses: [
      { key: isLost ? 'anyway' : 'yes', name: 'trash', label: words.delete, press: () => acts.yes() },
      { key: 'cancel', name: 'close', label: words.cancel, press: () => acts.close() },
    ],
    details: isLost ? words.lost(menu.lost, names.length > 1) : words.names(names.slice(0, NAMED).join(', '), Math.max(0, names.length - NAMED)),
  })
}

/** The branches deleted last. Git forgets them, so their hashes stay here until waved away. */
export function deletedLine(kit: Kit, t: Strings, deleted: BranchInfo[], acts: BranchActs, columns: number) {
  const words = t.branch
  if (deleted.length === 0) return null
  const names = deleted.slice(0, NAMED).map(b => `${b.name} (${b.oid.slice(0, 7)})`)
  return strip(kit, t, columns, {
    key: 'deleted',
    name: 'trash',
    says: words.wereDeleted(deleted.length),
    presses: [
      { key: 'restore', name: 'undo', label: words.restore, press: () => acts.restore() },
      { key: 'forget', name: 'check', label: words.forget, press: () => acts.forget() },
    ],
    details: words.names(names.join(', '), Math.max(0, deleted.length - NAMED)),
  })
}
