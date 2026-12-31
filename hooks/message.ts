// A commit's message laid out in lines. The pane has to know how many there are before the app draws them:
// the graph runs on beside them, at their height.

/** What each letter from the space to `~` takes in the app's font, in hundredths of the text's size. */
const LETTERS = [
  26, 26, 47, 64, 60, 100, 68, 26, 33, 33, 50, 60, 26, 45, 26, 33, 63, 42, 63, 61, 66, 61, 61, 58, 61, 61, 26, 26, 60, 60, 60, 52,
  88, 71, 65, 73, 72, 60, 58, 77, 73, 26, 53, 66, 55, 89, 73, 79, 60, 79, 63, 58, 58, 72, 71, 100, 64, 64, 62, 33, 33, 33, 60, 45,
  31, 52, 60, 55, 60, 56, 38, 60, 56, 23, 23, 53, 23, 85, 56, 58, 60, 60, 38, 49, 38, 56, 53, 79, 53, 54, 47, 33, 26, 33, 60,
]
/** A little wide: a line past the edge would lose its end, one broken early loses nothing. */
const MARGIN = 1.05

const letter = (char: string): number => {
  const code = char.codePointAt(0) ?? 0
  return LETTERS[code - 32] ?? (code < 0x2e80 ? 62 : 100)
}

/** About how wide a text is drawn, in pixels. */
export function widthOf(text: string, size: number): number {
  let sum = 0
  for (const char of text) sum += letter(char)
  return (sum * size * MARGIN) / 100
}

/** The text in lines of at most `room` pixels, broken at spaces, and inside a word only where it has a line to itself. */
export function wrap(text: string, size: number, room: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of text.trim().split(/\s+/)) {
    const longer = line ? `${line} ${word}` : word
    if (widthOf(longer, size) <= room) {
      line = longer
      continue
    }
    if (line) lines.push(line)
    line = ''
    for (const char of word) {
      if (line && widthOf(line + char, size) > room) {
        lines.push(line)
        line = ''
      }
      line += char
    }
  }
  return line || lines.length === 0 ? [...lines, line] : lines
}

/** What each letter of code takes, in hundredths of the text's size. */
const CODE_LETTER = 62

/** How many letters wide code is: Han, kana and most emoji take two. */
const lettersIn = (text: string): number => [...text].reduce((sum, char) => sum + ((char.codePointAt(0) ?? 0) < 0x2e80 ? 1 : 2), 0)

/** Code in lines of at most `room` pixels, with all its spaces: broken after one of them, or in a word where none is near the end. */
function wrapCode(text: string, size: number, room: number): string[] {
  const most = Math.max(8, Math.floor((room * 100) / (size * CODE_LETTER)))
  const lines: string[] = []
  let line = ''
  let length = 0
  for (const char of text) {
    const width = lettersIn(char)
    if (length + width > most) {
      const space = line.lastIndexOf(' ') + 1
      const end = space > line.length / 2 ? space : line.length
      lines.push(line.slice(0, end))
      line = line.slice(end)
      length = lettersIn(line)
    }
    line += char
    length += width
  }
  return [...lines, line]
}

/** The text, or its start and its end with a mark between, in at most `room` pixels. */
export function fit(text: string, size: number, room: number): string {
  if (widthOf(text, size) <= room) return text
  const chars = [...text]
  for (let kept = chars.length - 1; kept > 3; kept--) {
    const tail = Math.floor(kept / 3)
    const short = `${chars.slice(0, kept - tail).join('')}…${chars.slice(-tail).join('')}`
    if (widthOf(short, size) <= room) return short
  }
  return '…'
}

/** The end of a folder's path, by whole names: that is what tells two of them apart. */
export function fitPath(path: string, size: number, room: number): string {
  const names = path.split('/')
  for (let from = 0; from < names.length; from++) {
    const short = `${from > 0 ? '…/' : ''}${names.slice(from).join('/')}`
    if (widthOf(short, size) <= room) return short
  }
  return fit(names[names.length - 1] ?? path, size, room)
}

export type MessageLine = {
  kind: 'text' | 'strong' | 'code' | 'gap'
  text: string
  /** Pixels in from the left. */
  left: number
}

/** `mark` is what stands before an item's first line; its other lines start under its text. */
type Block = { kind: MessageLine['kind']; mark: string; level: number; text: string }

const ITEM = /^(\s*)([-*+•]|\d{1,3}[.)])\s+(\S.*)$/
const RULE = /^\s*([-*_=]\s*){3,}$/
/** Not what git lists after `# Conflicts:`, which stands further in. */
const HEADING = /^#{1,6} (\S.*)$/
const FENCE = /^\s*(`{3,}|~{3,})(.*)$/
/** Starts a line of its own: a quote, a table, a comment, a `Key: value` trailer. */
const OWN_LINE = /^([>|#]|[A-Z][\w-]*: |BREAKING[ -]CHANGE: |\(cherry picked from )/
/** A line this long was broken for want of room, not because it was over. */
const BROKEN_AT = 40
/** Pixels from one level of a list to the next. */
const LEVEL = 14

/** Joins the lines an author broke at 72 columns, and tells apart what stands on a line of its own. */
function blocksOf(body: string): Block[] {
  const blocks: Block[] = []
  /** The lists open around a line: where their marks stand, and their texts. */
  let lists: { at: number; text: number }[] = []
  let fence = ''
  let isAfterGap = true
  let last = ''
  const put = (kind: Block['kind'], text: string, mark = '', level = 0) => blocks.push({ kind, mark, level, text })
  const gap = () => {
    if (!isAfterGap) put('gap', '')
    isAfterGap = true
  }
  for (const raw of body.replace(/\r/g, '').replace(/\t/g, '    ').split('\n')) {
    const line = raw.trimEnd()
    const indent = line.length - line.trimStart().length
    const [, marks = '', info = ''] = FENCE.exec(line) ?? []
    if (fence) {
      // Only as many of the same marks, alone, close it.
      if (marks.startsWith(fence) && !info) fence = ''
      else put('code', line)
      isAfterGap = false
      last = ''
      continue
    }
    if (marks && !(marks.startsWith('`') && info.includes('`'))) {
      fence = marks
      // A word there names a language; anything more was meant to be read.
      if (/\s/.test(info.trim())) put('code', info.trim())
      continue
    }
    if (!line || RULE.test(line)) {
      gap()
      continue
    }
    const previous = blocks[blocks.length - 1]
    const wasAfterGap = isAfterGap
    isAfterGap = false
    const item = ITEM.exec(line)
    const heading = HEADING.exec(line)
    if (item) {
      lists = [...lists.filter(l => l.at < indent), { at: indent, text: indent + (item[2] ?? '').length + 1 }]
      put('text', item[3] ?? '', /\d/.test(item[2] ?? '') ? (item[2] ?? '') : '•', lists.length - 1)
    } else if (heading) {
      lists = []
      put('strong', heading[1] ?? '')
    } else if (previous?.kind === 'code' && !wasAfterGap ? indent >= 4 : wasAfterGap && indent > (lists[lists.length - 1]?.text ?? 2) + 1) {
      put('code', line.slice(4))
    } else if (
      !wasAfterGap &&
      previous?.kind === 'text' &&
      !OWN_LINE.test(line) &&
      // Under an item, what is indented belongs to it, however short the line above.
      ((previous.mark && indent > 0) || (last.length >= BROKEN_AT && !last.endsWith(':')))
    ) {
      previous.text += ` ${line.trimStart()}`
    } else {
      if (indent === 0) lists = []
      put('text', line.trimStart(), '', lists.length)
    }
    last = line
  }
  while (blocks[blocks.length - 1]?.kind === 'gap') blocks.pop()
  return blocks
}

/** A message in lines that fit in `room` pixels, its code in letters of a size of its own. */
export function messageLines(body: string, size: number, codeSize: number, room: number): MessageLine[] {
  return blocksOf(body).flatMap(({ kind, mark, level, text }): MessageLine[] => {
    if (kind === 'gap') return [{ kind, text, left: 0 }]
    if (kind === 'code') return wrapCode(text, codeSize, room).map(line => ({ kind, text: line, left: 0 }))
    const left = Math.min(level * LEVEL, room / 3)
    const hang = mark ? widthOf(`${mark} `, size) : 0
    return wrap(text, size, Math.max(60, room - left - hang)).map((line, k) =>
      mark && k === 0 ? { kind, text: `${mark} ${line}`, left } : { kind, text: line, left: Math.floor(left + hang / MARGIN) },
    )
  })
}
