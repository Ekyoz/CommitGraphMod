// What unfolds under a branch: its actions, then the name to type or the question to answer.
import type { RenderElement } from 'claude-code'

import type { BranchInfo, BranchMenu, Snapshot } from '../types'
import { type BranchActs, GONE, goneOf, isCurrent, isFree } from './branch-acts'
import { held, type Kit } from './parts'
import type { Strings } from './strings'
import type { Surface } from './view'

/** Names listed in a question before the rest is only counted. */
const NAMED = 6
/** A button of the app, with its margins. */
const BUTTON_PX = 28

type Press = Parameters<Kit['Button']>[0]['onPress']

const button = ({ Button }: Kit, key: string, label: string, press: Press) => (
  <Button key={`act:${key}`} onPress={press}>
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
      <Text size="footnote">{m.step === 'lost' ? words.lost(m.lost, m.targets.length > 1) : ask}</Text>
      {problem(kit, m)}
      {buttons(kit, t, m, [
        m.step === 'lost' ? button(kit, 'anyway', words.anyway, () => acts.yes()) : button(kit, 'yes', words.delete, () => acts.yes()),
        button(kit, 'cancel', words.cancel, () => (m.of === GONE ? acts.close() : acts.toActions())),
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

export function branchMenu(kit: Kit, t: Strings, m: BranchMenu, b: BranchInfo, s: Snapshot, acts: BranchActs, copy: (text: string, surface: Surface) => Promise<unknown>) {
  const { Box, Input, Text } = kit
  const words = t.branch
  const note = (text: string) => (
    <Text size="caption" dimColor>
      {text}
    </Text>
  )
  const body = () => {
    if (m.step === 'delete' || m.step === 'lost') {
      return question(kit, t, m, b.isRemote ? words.askRemote(b.name) : words.ask(b.name, b.upstream !== null && !b.isGone), acts)
    }
    if (m.step === 'create' || m.step === 'rename') {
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
    const isHere = isCurrent(b, s)
    const isTwinned = s.branches.some(x => !x.isRemote && x.name === b.name.slice(b.name.indexOf('/') + 1))
    return (
      <Box flexDirection="column" gap="xs">
        {buttons(kit, t, m, [
          ...(b.isRemote || !isFree(b, s) ? [] : [button(kit, 'switch', words.switch, () => acts.switchTo(b))]),
          ...(b.isRemote && !isTwinned ? [button(kit, 'track', words.track, () => acts.track(b))] : []),
          button(kit, 'create', words.newBranch, () => acts.ask('create', b)),
          ...(b.isRemote ? [] : [button(kit, 'rename', words.rename, () => acts.ask('rename', b))]),
          button(kit, 'copy', words.copy, press => copy(b.name, press.surface)),
          ...(isFree(b, s) ? [button(kit, 'delete', words.delete, () => acts.askDelete(b.full, [b]))] : []),
        ])}
        {isHere ? note(words.isCurrent) : b.worktree ? note(words.elsewhere(b.worktree)) : b.isDefault ? note(words.isDefault) : null}
        {problem(kit, m)}
      </Box>
    )
  }
  return (
    <Box key={`menu-of:${b.full}`} flexDirection="column" paddingLeft={3} paddingRight="xs" paddingY="xs">
      {body()}
    </Box>
  )
}

/** The local branches left behind by a delete on the remote, and the button that deletes them all. */
export function goneLine(kit: Kit, t: Strings, m: BranchMenu | null, s: Snapshot, acts: BranchActs) {
  const { Box, Text } = kit
  const words = t.branch
  const gone = goneOf(s)
  const isAsking = m?.of === GONE && (m.step === 'delete' || m.step === 'lost')
  if (gone.length === 0) return null
  const named = (isAsking ? m.targets : gone).map(b => b.name)
  return (
    <Box key="gone" flexDirection="column" paddingX="xs" paddingY="xs" backgroundColor="userMessageBackground">
      {isAsking ? (
        question(kit, t, m, words.askGone(named.slice(0, NAMED).join(', '), Math.max(0, named.length - NAMED)), acts)
      ) : (
        <Box alignItems="center" gap="sm">
          <Box flexGrow={1} flexShrink={1}>
            <Text size="footnote">{words.gone(gone.length)}</Text>
          </Box>
          {button(kit, 'clean', words.clean, () => acts.askDelete(GONE, gone))}
        </Box>
      )}
      {!isAsking && m?.of === GONE ? problem(kit, m) : null}
    </Box>
  )
}

/** The branches deleted last. Git forgets them, so their hashes stay here until waved away. */
export function deletedLine(kit: Kit, t: Strings, deleted: BranchInfo[], acts: BranchActs) {
  const { Box, Text } = kit
  const words = t.branch
  if (deleted.length === 0) return null
  const names = deleted.slice(0, NAMED).map(b => `${b.name} (${b.oid.slice(0, 7)})`)
  return (
    <Box key="deleted" flexDirection="column" gap="xs" paddingX="xs" paddingY="xs" backgroundColor="userMessageBackground">
      <Text size="footnote">{words.wereDeleted(names.join(', '), Math.max(0, deleted.length - NAMED))}</Text>
      <Box alignItems="center" gap="xs">
        {button(kit, 'restore', words.restore, () => acts.restore())}
        {button(kit, 'forget', words.forget, () => acts.forget())}
      </Box>
    </Box>
  )
}
