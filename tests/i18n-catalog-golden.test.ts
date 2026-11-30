/**
 * B34 — the GOLDEN COPY of the strings this app ships, and the reason it is written the
 * long way round.
 *
 * This file is the statement of what ships. Its forty-four halves are a THIRD object in the room: they
 * are carried as literals here and compared against the catalog, so a byte changed in
 * `src/i18n/messages.ts` fails a test rather than only a card leg or an out-of-band diff. The
 * literals were transcribed from `git show d2b6d78:src/i18n/messages.ts` lines 18-27 by a script that
 * copied the bytes, never by a hand that retyped them — the block is NFC and carries U+2026 twice,
 * U+0623 four times, four shadda, a fathatan, a kasratan and two em dashes, every one of which has a
 * display-identical, byte-different alternative. Any editor or tool that "normalizes" this file on
 * save turns it red; that is the design, so do not tidy what it flags.
 *
 * THE DUPLICATION IS THE MECHANISM, NOT SLOPPINESS. `tests/feed-page.test.tsx` asserts
 * `expect(t(key, 'en')).toBe(MESSAGES[key].en)` and its `ar` twin: the reader judged against the table
 * it reads, with nothing independent in the room, so those lines pass whatever the catalog holds —
 * measured by `d-zekr`, who replaced all seven pairs with aa1/bb1 ... aa7/bb7 and stayed green. Do
 * NOT "fix" the apparent redundancy here by pointing these literals back at `MESSAGES`: that deletes
 * this card while leaving a green suite.
 *
 * B40 is that deliberate act, and it was done the same way: fourteen pairs joined the catalog and
 * the twenty-eight new halves below were COPIED out of `src/i18n/messages.ts` by a script, in the
 * SAME commit as the catalog change, because a golden that lags its catalog is precisely what the
 * two-way key-set leg below exists to catch. The six census counts in the form leg keep their B34
 * values by construction and were re-measured after this growth: the fourteen new option names
 * were worded to contain none of the six characters those counts guard (alef-with-hamza above,
 * shadda, fathatan, kasratan, em dash, ellipsis), so a later card that adds one of them finds this
 * leg red and decides the new census consciously instead of inheriting a stale number.
 *
 * Editing the golden is a deliberate act, and later it is the right one: a decided wording change
 * updates golden AND catalog in the same commit, and a commit that touches the catalog alone goes red.
 *
 * Deliberately out of this file: whether the Arabic is good Arabic or even Arabic-script (that is
 * B29's `check:i18n` gate), and anything rendered (B32's environment). It stays in vitest's default
 * `node` environment — this is string law, not markup.
 */

import { Buffer } from 'node:buffer'

import { describe, expect, it } from 'vitest'

import { MESSAGES, t, type Lang, type MessageKey } from '../src/i18n/messages'

/** Forty-four literals, one per shipped half: fourteen copied from `d2b6d78`, twenty-eight from the
 *  catalog lines this card grew at `f1ee410`, two transcribed by the B49 card, all of them by script. */
const GOLDEN = {
  loading: { en: 'loading…', ar: 'جارٍ التحميل…' },
  live: { en: 'live', ar: 'مباشر' },
  cache: { en: 'saved copy', ar: 'نسخة محفوظة' },
  sample: { en: 'bundled sample', ar: 'عيّنة مضمّنة' },
  balanced: { en: 'picked channel-first', ar: 'الاختيار بالقناة أولًا' },
  unbalanced: { en: 'sample list — not channel-balanced', ar: 'عيّنة — غير موزّنة على القنوات' },
  empty: {
    en: 'No clips and no connection. Check the network and try again.',
    ar: 'لا توجد مقاطع ولا اتصال. تأكد من الشبكة وحاول مرة أخرى.',
  },
  offline: { en: 'Offline', ar: 'لا يوجد اتصال' },
  retry: { en: 'Try again', ar: 'إعادة المحاولة' },
  settings: { en: 'Settings', ar: 'الإعدادات' },
  autoplay: { en: 'Autoplay', ar: 'تشغيل تلقائي' },
  sound: { en: 'Sound', ar: 'الصوت' },
  unmute: { en: 'Unmute', ar: 'أظهر الصوت' },
  theme: { en: 'Theme', ar: 'المظهر' },
  language: { en: 'Language', ar: 'اللغة' },
  channel: { en: 'Channel', ar: 'القناة' },
  refresh: { en: 'Refresh', ar: 'تحديث' },
  light: { en: 'Light', ar: 'فاتح' },
  dark: { en: 'Dark', ar: 'داكن' },
  system: { en: 'System', ar: 'النظام' },
  english: { en: 'English', ar: 'الإنجليزية' },
  arabic: { en: 'Arabic', ar: 'العربية' },
  resolution: { en: 'Resolution', ar: 'الدقة' },
  captions: { en: 'Captions', ar: 'الترجمة' },
  allChannels: { en: 'All channels', ar: 'كل القنوات' },
  auto: { en: 'Auto', ar: 'تلقائي' },
} as const

const GOLDEN_KEYS = Object.keys(GOLDEN) as (keyof typeof GOLDEN)[]
const LANGS: Lang[] = ['en', 'ar']

describe('golden copy of the shipped strings (B34)', () => {
  // Two-way key-set law, so the SHAPE fails as loudly as the content: an eighth pair added to the
  // catalog without touching the golden is caught by direction 1, and a pair dropped from the catalog
  // while the golden still speaks for it is caught by direction 2.
  it('the golden and the catalog name exactly the same keys, checked in both directions', () => {
    const catalog = new Set(Object.keys(MESSAGES))
    const golden = new Set<string>(GOLDEN_KEYS)
    for (const key of catalog) {
      expect(golden.has(key), `catalog key ${key} has no golden half — the catalog grew past the golden`).toBe(true)
    }
    for (const key of golden) {
      expect(catalog.has(key), `golden key ${key} is not in the catalog — the catalog dropped a shipped pair`).toBe(true)
    }
    expect(golden.size, 'the golden carries twenty-six pairs').toBe(26)
  })

  it('every golden entry is a pair with exactly the two shipped languages', () => {
    for (const key of GOLDEN_KEYS) {
      expect(Object.keys(GOLDEN[key]).sort(), `${key} carries en and ar only`).toEqual(['ar', 'en'])
    }
  })

  // The forty-four literal comparisons, each against BOTH readers: the table itself and the only
  // function a page is allowed to use. `toBe` on strings is codepoint-sequence identity, which is
  // byte identity once both are UTF-8, so the buffer comparison below is belt-and-braces over the
  // same claim rather than a second opinion.
  //
  // The `as MessageKey` cast is safe only because the key-set leg above runs in this same file. If
  // the two key sets ever diverge, `t()` returns undefined for the unknown key and these assertions
  // go red — they never pass on the strength of the cast.
  it('all forty-four shipped halves are byte-identical to the golden, through MESSAGES and through t()', () => {
    for (const key of GOLDEN_KEYS) {
      for (const lang of LANGS) {
        const want = GOLDEN[key][lang]
        const fromTable: string = MESSAGES[key as MessageKey][lang]
        const fromReader: string = t(key as MessageKey, lang)
        expect(fromTable, `MESSAGES.${key}.${lang} must ship the golden byte`).toBe(want)
        expect(fromReader, `t('${key}', '${lang}') must return the golden byte`).toBe(want)
        expect([...Buffer.from(fromTable, 'utf8')], `UTF-8 bytes of ${key}.${lang} from the table`).toEqual([
          ...Buffer.from(want, 'utf8'),
        ])
        expect([...Buffer.from(fromReader, 'utf8')], `UTF-8 bytes of ${key}.${lang} from t()`).toEqual([
          ...Buffer.from(want, 'utf8'),
        ])
      }
    }
  })

  // Form, not content. This asserts nothing about the Arabic being good Arabic - only that the
  // bytes in THIS file are the NFC bytes they were copied as, and that the characters with
  // display-identical byte-different alternatives are still the characters they look like. A save-time
  // rewrite shows up here before it shows up anywhere else. A catalog written in some other
  // normalization form fails the byte legs above instead.
  it('the golden is stored in NFC and its hard characters survived transcription', () => {
    const halves = GOLDEN_KEYS.flatMap((key) => LANGS.map((lang) => GOLDEN[key][lang]))
    for (const half of halves) {
      expect(half, 'each golden half is stored in NFC form').toBe(half.normalize('NFC'))
    }
    const shipped = halves.join('')
    const count = (ch: string) => [...shipped].filter((c) => c === ch).length
    expect(count('…'), 'HORIZONTAL ELLIPSIS, twice').toBe(2)
    expect(count('أ'), 'ALEF WITH HAMZA ABOVE, four times').toBe(4)
    expect(count('ّ'), 'SHADDA, four times').toBe(4)
    expect(count('ً'), 'FATHATAN, once').toBe(1)
    expect(count('ٍ'), 'KASRATAN, once').toBe(1)
    expect(count('—'), 'EM DASH, twice').toBe(2)
    expect(shipped, 'no shipped ellipsis reached the golden as three ASCII dots').not.toMatch(/\.\.\./)
    expect(shipped.includes('\u0623\u0654'), 'no shipped alef reached the golden pre-decomposed').toBe(false)
  })
})
