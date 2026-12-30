// Ages, dates, and lines cut to the room there is.
import type { Strings } from './strings'

const two = (n: number) => String(n).padStart(2, '0')
const time = (d: Date) => `${two(d.getHours())}:${two(d.getMinutes())}`

export function age(at: number, now: number, t: Strings): string {
  const min = Math.floor((now - at) / 60_000)
  if (min < 1) return t.now
  if (min < 60) return t.minutes(min)
  if (min < 24 * 60) return t.hours(Math.floor(min / 60))
  const days = Math.floor(min / 1440)
  if (days < 7) return t.days(days)
  const d = new Date(at)
  const month = t.months[d.getMonth()] ?? ''
  return d.getFullYear() === new Date(now).getFullYear() ? `${d.getDate()} ${month}` : `${month} ${d.getFullYear()}`
}

/** The same in every language, and sorts as it reads. */
export function stamp(at: number): string {
  const d = new Date(at)
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${time(d)}`
}

export function fullDate(at: number, t: Strings): string {
  const d = new Date(at)
  return t.fullDate(d.getDate(), t.months[d.getMonth()] ?? '', d.getFullYear(), time(d))
}

export function cut(text: string, max: number): string {
  const chars = [...text]
  if (chars.length <= max) return text
  const tail = Math.floor((max - 1) / 3)
  return `${chars.slice(0, max - 1 - tail).join('')}…${tail > 0 ? chars.slice(-tail).join('') : ''}`
}

/** Starts a line of its own: an item, a quote, indented code, a `Key: value` trailer. */
const OWN_LINE = /^(\s|[-*+>#|]|\d+[.)]\s|[A-Z][\w-]*: )/

/** Joins the lines an author broke at 72 columns, so that they break where the pane ends. */
function reflow(text: string): string[] {
  const out: string[] = []
  for (const line of text.split('\n')) {
    const last = out[out.length - 1]
    if (last && line && !OWN_LINE.test(line)) out[out.length - 1] = `${last.trimEnd()} ${line}`
    else if (line || last) out.push(line)
  }
  return out
}

/** Lines of at most `width` characters, broken at spaces: each takes a row of a known height. */
export function wrapLines(text: string, width: number, max: number): string[] {
  const lines: string[] = []
  for (const paragraph of reflow(text)) {
    let line = ''
    for (const word of paragraph.trimEnd().split(' ')) {
      if (line && line.length + 1 + word.length > width) {
        lines.push(line)
        line = word
      } else line = line ? `${line} ${word}` : word
    }
    lines.push(line)
  }
  return lines.length > max ? [...lines.slice(0, max - 1), '…'] : lines
}
