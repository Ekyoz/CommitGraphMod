import { expect, test } from 'claude-code/testing'
import { reveal, type Target } from './reveal'

/** An app that, as the real one, learns where rows are only when the pane moves. */
function appWith({ row, known = null, isDrawnAt = 0 }: { row: number; known?: number | null; isDrawnAt?: number }) {
  const END = 500
  const app = { at: 0, time: 0, known, moves: [] as Target[] }
  const moveTo = (offset: number) => {
    if (offset !== app.at && app.time >= isDrawnAt) app.known = row
    app.at = offset
  }
  const go = async (to: Target) => {
    if (typeof to === 'object' && app.known === null) return false
    app.moves.push(to)
    moveTo(typeof to === 'object' ? (app.known ?? 0) : to === 'end' ? END : 0)
    return true
  }
  return { app, mover: { go, offset: () => app.at, sleep: async (ms: number) => void (app.time += ms) } }
}
const key = 'row:head'

test('a row the app does not know yet is reached by way of the end', async () => {
  const { app, mover } = appWith({ row: 218 })
  await reveal(key, mover)
  expect(app.at).toBe(218)
  expect(app.moves).toEqual(['end', { key }])
})

test('a row that was known elsewhere is aimed at again once the pane has moved', async () => {
  const { app, mover } = appWith({ row: 218, known: 222 })
  await reveal(key, mover)
  expect(app.at).toBe(218)
})

test('a row drawn late is reached all the same, by the other edge', async () => {
  const { app, mover } = appWith({ row: 218, isDrawnAt: 300 })
  await reveal(key, mover)
  expect(app.at).toBe(218)
})

test('a row that never shows leaves the pane at its top', async () => {
  const { app, mover } = appWith({ row: 218, isDrawnAt: Infinity })
  await reveal(key, mover)
  expect(app.at).toBe(0)
})
