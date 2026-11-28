/**
 * THE STRING CATALOG — B28 introduced this layer; nothing in it is a restoration, because no
 * `src/i18n/` existed before this card.
 *
 * One key, one EN/AR pair, and `t()` below as the only reader. No formatting logic, no plurals, no
 * interpolation, no markup: a page asks for a string in a language and gets a string. The markup
 * that places a pair — the right-to-left spans — stays in the component that renders it, partly
 * because a `.ts` module holds no JSX and partly because a catalog that spelled markup would be the
 * formatting logic this file is defined not to grow.
 *
 * The seven keys arrived from `src/pages/FeedPage.tsx`, whose inline `const LABELS` table this card
 * deleted; the strings travelled unchanged, ellipsis and em dash included. EN and AR ship together
 * (AI_RULES.md → Languages) and neither half is derived from the other. Whether an Arabic string is
 * good Arabic is the operator's review, not a gate's.
 */

export const MESSAGES = {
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
} as const

/** Every catalog key. A caller can only ask for one of these, and a typo fails the type. */
export type MessageKey = keyof typeof MESSAGES

/** The two languages that ship together. Not a locale list: a pair, per key. */
export type Lang = 'en' | 'ar'

/**
 * The only reader. One key, one language, one string — and no fallback, on purpose. A missing key
 * is a type error at build time, and a silent English fallback would hide an untranslated string in
 * the one place AR users would see it.
 */
export function t(key: MessageKey, lang: Lang): string {
  return MESSAGES[key][lang]
}
