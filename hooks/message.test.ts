import { expect, test } from 'claude-code/testing'

import { fit, fitPath, messageLines, widthOf, wrap } from './message'

const textOf = (body: string, room = 2_000) => messageLines(body, 13, 12, room).map(l => l.text)

test('lines broken at 72 columns are joined, short ones are left as they were written', () => {
  expect(textOf('The logs of the SDK, the modules and the libraries share one\nconfiguration.')).toEqual([
    'The logs of the SDK, the modules and the libraries share one configuration.',
  ])
  expect(textOf('Fixes #12\nCloses #13')).toEqual(['Fixes #12', 'Closes #13'])
  // What a sentence announces is not the rest of it.
  expect(textOf('These are now read from the environment of the process:\nAPP_LOG_LEVEL')).toEqual(['These are now read from the environment of the process:', 'APP_LOG_LEVEL'])
  expect(textOf('One.\n\n\n\nTwo.\n\n')).toEqual(['One.', '', 'Two.'])
})

test('an item keeps to itself, and its next lines start under its text', () => {
  const lines = messageLines('- a first item long enough to be broken, for want\n  of room\n  - inside it\n- the second\n1. a number', 13, 12, 200)
  const [first, second] = lines
  expect(first?.text.startsWith('• a first item')).toBe(true)
  expect(first?.left).toBe(0)
  expect(second?.text.startsWith('•')).toBe(false)
  expect(Number(second?.left)).toBeGreaterThan(5)
  expect(lines.map(l => l.text)).toContain('• inside it')
  expect(Number(lines.find(l => l.text === '• inside it')?.left)).toBeGreaterThan(5)
  expect(lines.find(l => l.text === '• the second')?.left).toBe(0)
  expect(lines[lines.length - 1]).toEqual({ kind: 'text', text: '1. a number', left: 0 })
  for (const l of lines) expect(l.left + widthOf(l.text, 13) <= 200).toBe(true)
})

test('code is left as it is, and trailers have a line each', () => {
  const body = 'Use it so:\n\n    configure(\n      level="info")\n\n```\na   b\n```\nRefs: APP-123, and a line that is long enough to be broken\nSigned-off-by: Ada'
  const lines = messageLines(body, 13, 12, 2_000)
  expect(lines.filter(l => l.kind === 'code').map(l => l.text)).toEqual(['configure(', '  level="info")', 'a   b'])
  expect(lines.slice(-2).map(l => l.text)).toEqual(['Refs: APP-123, and a line that is long enough to be broken', 'Signed-off-by: Ada'])
  // After a list too: its items are not indented that far.
  expect(messageLines('- one\n\n  more of it\n\n    run()\n    stop()', 13, 12, 2_000).map(l => l.kind)).toEqual(['text', 'gap', 'text', 'gap', 'code', 'code'])
  expect(messageLines('## Why\ntext', 13, 12, 2_000)[0]).toEqual({ kind: 'strong', text: 'Why', left: 0 })
})

test('no line is wider than the room, whatever it holds', () => {
  const texts = ['a b c d e f g h', `https://example.com/${'long'.repeat(40)}`, 'WWWW MMMM @@@@ WWWW MMMM', '日本語のコミットメッセージはここで折り返す', 'é à ü ñ — « oui »', '']
  for (const text of texts) {
    const lines = wrap(text, 13, 90)
    for (const line of lines) expect(widthOf(line, 13) <= 90).toBe(true)
    expect(lines.join('').replace(/ /g, '')).toBe(text.replace(/ /g, ''))
  }
})

test('a name too long keeps both its ends, a folder its last names', () => {
  expect(fit('main', 12, 100)).toBe('main')
  const short = fit('origin/chore/a-very-long-name-that-people-write-cleanup', 12, 120)
  expect(short).toMatch(/^origin\/.*….*up$/)
  expect(widthOf(short, 12) <= 120).toBe(true)
  expect(fitPath('src/app/community/agno', 12, 400)).toBe('src/app/community/agno')
  expect(fitPath('src/app/community/agno', 12, 110)).toBe('…/community/agno')
})

test('a fence is closed only by its own marks, and nothing around it is lost', () => {
  const kinds = (body: string) => messageLines(body, 13, 12, 2_000).map(l => [l.kind, l.text])
  expect(kinds('```npm install``` fixes the build\n- and more')).toEqual([['text', '```npm install``` fixes the build'], ['text', '• and more']])
  expect(kinds('```sh\na\n~~~~~\nb\n```\ndone')).toEqual([['code', 'a'], ['code', '~~~~~'], ['code', 'b'], ['text', 'done']])
  expect(kinds('````\n```\nin\n```\n````\nout')).toEqual([['code', '```'], ['code', 'in'], ['code', '```'], ['text', 'out']])
  expect(kinds('```==> brew doctor\nWarning\n```')).toEqual([['code', '==> brew doctor'], ['code', 'Warning']])
})

test('trailers never run on, whatever stands above them', () => {
  const by = 'Signed-off-by: Somebody Long Enough <somebody@example.com>'
  const told = [by, '(cherry picked from commit 0123456789abcdef)', by, 'BREAKING CHANGE: the old name is gone']
  expect(textOf(told.join('\n'))).toEqual(told)
  expect(textOf('# Conflicts:\n#\tsrc/a-file-with-a-name-long-enough-to-count.ts\n#\tsrc/b.ts').length).toBe(3)
})

test('a paragraph under a number is no code, and long code is broken, not cut', () => {
  const [, , under] = messageLines('1. First\n\n    Then a sentence.', 13, 12, 2_000)
  expect(under?.kind).toBe('text')
  const code = `    ${'x = 1; '.repeat(30)}`
  const lines = messageLines(code, 13, 12, 300)
  expect(lines.length).toBeGreaterThan(3)
  expect(lines.map(l => l.text).join('')).toBe(code.slice(4).trimEnd())
  for (const l of lines.slice(0, -1)) expect(l.text.endsWith(' ')).toBe(true)
  const word = messageLines(`    ${'x'.repeat(300)}`, 13, 12, 300).map(l => l.text)
  expect(word.length).toBeGreaterThan(3)
  expect(word.join('')).toBe('x'.repeat(300))
  // However deep a list goes, it leaves its text some room.
  const deep = Array.from({ length: 30 }, (_, n) => `${'  '.repeat(n)}- item`).join('\n')
  for (const l of messageLines(deep, 13, 12, 300)) expect(l.left).toBeLessThan(120)
})
