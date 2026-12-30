import { expect, test } from 'claude-code/testing'

import { CHOICES, DEFAULTS, isToggle, SECTIONS, settingsOf } from './settings'
import { stringsOf } from './strings'
import { age, fullDate, stamp } from './words'

test('what was stored is kept only where this version knows it', () => {
  expect(settingsOf(undefined)).toEqual(DEFAULTS)
  expect(settingsOf('junk')).toEqual(DEFAULTS)
  expect(settingsOf({ language: 'fr', rowHeight: 'giant', tags: 'no', toString: 1, gone: true })).toEqual({ ...DEFAULTS, language: 'fr' })
})

test('every setting is on the screen once, with a name for it and for its values', () => {
  const keys = SECTIONS.flatMap(s => [...s.keys]).sort()
  expect(keys).toEqual((Object.keys(DEFAULTS) as (keyof typeof DEFAULTS)[]).sort())
  for (const language of CHOICES.language) {
    const t = stringsOf(language)
    for (const key of keys) {
      expect(t.labels[key].length > 0).toBe(true)
      if (!isToggle(key)) for (const value of CHOICES[key]) expect(typeof (t.options[key] as Record<string, string>)[value]).toBe('string')
    }
  }
})

test('ages and dates, in both languages', () => {
  const [en, fr] = [stringsOf('en'), stringsOf('fr')]
  const now = new Date(2026, 11, 29, 14, 5).getTime()
  const ago = (min: number) => now - min * 60_000
  expect([0, 5, 180, 2 * 1440].map(min => age(ago(min), now, en))).toEqual(['now', '5 min', '3 h', '2 d'])
  expect(age(ago(2 * 1440), now, fr)).toBe('2 j')
  expect(age(new Date(2026, 2, 4).getTime(), now, en)).toBe('4 Mar')
  expect(age(new Date(2024, 2, 4).getTime(), now, fr)).toBe('mars 2024')
  expect(fullDate(now, en)).toBe('Dec 29, 2026 at 14:05')
  expect(fullDate(now, fr)).toBe('29 déc. 2026 à 14:05')
  expect(stamp(now)).toBe('2026-12-29 14:05')
})
