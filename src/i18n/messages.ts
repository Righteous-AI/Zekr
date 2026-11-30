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

/**
 * B40 grew this catalog from seven pairs to twenty-one: the settings labels (B41 reads them), the
 * offline overlay pair, and the retry/refresh copy B43 and B47 will read. The Arabic half of
 * `offline` is the operator's own hand-named bytes, `لا يوجد اتصال`, carried as printed in the card
 * (NFC, 24 bytes) and guarded in NFC by the golden test as well as by the card leg. Every other
 * Arabic wording here is the translator's choice and stands for the operator's review, exactly
 * as the header of this file has always said. Nothing in `src/` reads the fourteen new keys yet —
 * that is B41, B43 and B47 — and `tests/i18n-catalog-golden.test.ts` carries all forty-four halves
 * as literals, copied from these bytes by script in the SAME commit, per B34's method.
 *
 * B49 grew this catalog to twenty-two pairs with one addition: `unmute`, whose AR half
 * `أظهر الصوت` is the operator's hand-named bytes (NFC, 19 bytes, sha256[0:16]
 * 66c6e031897a199e), carried as printed in the card and copied to the golden by script in
 * the SAME commit; the ReelPlayer button that borrowed `sound` moved to the new key there.
 */
