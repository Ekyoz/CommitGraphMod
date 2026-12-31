export type Target = 'start' | 'end' | { key: string }

/** The pane, as far as moving it goes: `go` says whether the app did, `offset` is where the last drawing stood. */
export type Mover = { go: (to: Target) => Promise<boolean>; offset: () => number; sleep: (ms: number) => Promise<unknown> }

/**
 * Brings a row just opened to the middle. The app says where rows are only as the pane moves: a new one is
 * unknown to it, or known where it was before. So where it is refused the pane goes to an edge first, and
 * once moved it aims again.
 */
export async function reveal(key: string, { go, offset, sleep }: Mover): Promise<void> {
  const goesSoon = async (isReady = () => true) => {
    for (let tries = 0; tries < 8; tries++) {
      await sleep(30)
      if (isReady() && (await go({ key }))) return true
    }
    return false
  }
  await sleep(90) // the app draws the row meanwhile
  const from = offset()
  if (await go({ key })) await goesSoon(() => offset() !== from)
  else if (!((await go('end')) && (await goesSoon()))) await ((await go('start')) && goesSoon())
}
