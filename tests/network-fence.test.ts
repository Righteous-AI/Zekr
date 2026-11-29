// The deny-by-default network fence. One fence, three scopes (PLAN.md SCOPE RULING +
// CARD-DEFECT-A12, as amended by the 02:06Z/02:14Z corrections and by the owner's option-C
// ruling of 2026-11-28): a rule can only judge what it is about.
//   code  src/**/{.ts,.tsx,.js,.jsx} only: no network primitive and no literal https:// origin,
//         EXCEPT at the two locations the design allows:
//           - src/lib/embeds/  : the YouTube embed hosts, and nothing else may live here
//           - src/lib/api.ts   : the single seam that owns fetch(, the feed origin literal and
//                                the poster host. One file, so the network surface has one owner.
//         The seam is not a licence to widen: fetch( is banned in every other file, and the feed
//         host literal is asserted to appear at the seam and nowhere else under src/.
//   data  src/data/**/*.json. A url-bearing key (key `url`, or a key ending `Url`) gets
//         BOTH judges: (a) the WHOLE value must parse, report protocol https:, and its
//         hostname must EQUAL an allow-listed host or end with "." + that host (dot
//         boundary) and may not START with a dot, so a scheme-less value, a //host value
//         and an http: value all fail and www.youtube.com satisfies youtube.com while
//         youtube.com.attacker.net, notyoutube.com and .youtube.com do not; and (b) the
//         http:// and https:// origin scans run over the same value, so an endpoint
//         nested inside a valid URL cannot hide behind it.
//         Any other non-prose key keeps only the origin scan -- no title or id is asked
//         to be an absolute URL.
//   prose the keys note, attribution, notice, license, source, description and comment
//         are exempt BY KEY NAME, never by path: prose naming a platform is a citation,
//         not an endpoint. That is what keeps the ODC-By line (https://hackertube.org)
//         in reels.sample.json intact. No seat edits src/data/** to satisfy this card.
// Fail-closed: an unreadable src/ or src/data/, data JSON that will not parse, and a url
// key holding anything but an absolute https: URL all fail rather than pass blind.
// Both gates run this one file: `npm run test`, `npm run check:network`.
//
// The allow-list is exactly three groups (R-18 as amended for option C, 2026-11-28):
//   (a) zekr.theredsea.top  -- the feed document, fetched at runtime with a conditional request
//   (b) YouTube embed hosts -- the official IFrame player and nothing else
//   (c) i.ytimg.com         -- clip posters
// The second platform's embed host left the product in that ruling, and there is deliberately no
// entry, example or comment for it anywhere in this repo: the network fence is mechanical, and a
// rule is easier to delete than a rule whose absence a test enforces.

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { extname, join, normalize, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

const SRC_DIR = 'src'
const DATA_DIR = join('src', 'data')
const EMBED_DIR = join('src', 'lib', 'embeds')
const SEAM_FILE = join('src', 'lib', 'api.ts')
// The single module allowed to import a bundled JSON reel list. One owner, so a second copy of
// the fallback cannot drift into the bundle from a component.
const DATA_ENTRY_FILE = join('src', 'data', 'source.ts')
const CODE_EXT = ['.ts', '.tsx', '.js', '.jsx']
const BINARY_EXT = ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif', '.ico', '.bmp', '.tiff', '.ttf', '.otf', '.woff', '.woff2', '.eot', '.mp3', '.mp4', '.webm', '.ogg', '.wav', '.pdf', '.zip', '.glb', '.wasm', '.bin']
const ALLOWED_HOSTS = ['youtube.com', 'youtube-nocookie.com', 'youtu.be', 'youtubeusercontent.com', 'i.ytimg.com', 'zekr.theredsea.top']
const PROSE_KEYS = ['note', 'attribution', 'notice', 'license', 'source', 'description', 'comment']
// A literal https:// origin, as the card writes it: stops at quotes, brackets, commas.
const HTTPS_LITERAL = /https:\/\/[^\s"'`()<>[\]{},;]+/g
const MARKERS = ['https://', 'http://']
const FEED_HOST = 'zekr.theredsea.top'
const FEED_ENDPOINT = 'https://zekr.theredsea.top/reels.json'
const POSTER_HOST = 'i.ytimg.com'
// Banned at every location, seam included.
const FORBIDDEN_ALWAYS: ReadonlyArray<readonly [string, RegExp]> = [
  ['XMLHttpRequest', /XMLHttpRequest/], ['axios', /\baxios\b/],
  ['WebSocket', /WebSocket/], ['navigator.sendBeacon', /navigator\s*\.\s*sendBeacon/],
  ['new EventSource', /new\s+EventSource/], ['import(', /\bimport\s*\(/],
]
// Allowed at exactly one location: the seam. The startup ladder needs the response status
// (200 vs 304) and the ETag header, which XMLHttpRequest cannot read portably and no other
// sanctioned mechanism provides.
const FORBIDDEN_AT_SEAM_ONLY: ReadonlyArray<readonly [string, RegExp]> = [['fetch(', /\bfetch\s*\(/]]

/** Reads a directory or throws: the fence will not report on a tree it cannot read. */
function readDir(dir: string, purpose: string): string[] {
  try {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory() ? readDir(join(dir, entry.name), purpose) : [join(dir, entry.name)],
    )
  } catch (error) {
    throw new Error(`the fence cannot read ${dir}/ (${purpose}): ${String(error)} -- failing closed`)
  }
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase().replace(/\.$/, '')
  } catch {
    return `(unparseable) ${url}`
  }
}

/** Dot-boundary host rule: the exact host, or a real subdomain. Never a bare suffix,
 *  and never a host already dotted off the root: .youtube.com is not a subdomain. */
function isAllowedHost(host: string): boolean {
  if (host.startsWith('.')) return false
  return ALLOWED_HOSTS.some((allowed) => host === allowed || host.endsWith(`.${allowed}`))
}

/** Where a literal for this host is allowed to be written. Two locations, three groups:
 *  the embed dir owns the playback hosts and the poster host, the seam owns the feed host. */
function allowedLocationsFor(host: string): Array<'embeds' | 'seam'> {
  if (host === FEED_HOST) return ['seam']
  if (host === POSTER_HOST) return ['embeds']
  return ['embeds']
}

/** A data key naming an endpoint: exactly `url`, or anything ending in `Url`. */
function isUrlKey(key: string): boolean {
  return key === 'url' || key.endsWith('Url')
}

/**
 * Every http:// and https:// origin in a string. Each marker starts a candidate, so an
 * endpoint nested in another URL's query is seen too: matching only the first literal
 * would let https://www.youtube.com/watch?u=https://evil.example/x vouch for evil.example.
 * Both markers count because a nested u=http://evil.example under an allowed https host is
 * the live smuggling form while D-4 is open.
 * Backlog (Phase C extractor, deliberately NOT fixed in this card): a protocol-relative
 * u=//evil.example/x is still invisible here, and so is a nested origin inside a location
 * where allow-listed hosts are permitted.
 */
function originsIn(text: string): string[] {
  const out: string[] = []
  for (const marker of MARKERS) {
    for (let i = text.indexOf(marker); i !== -1; i = text.indexOf(marker, i + marker.length)) {
      out.push(text.slice(i).match(/^https?:\/\/[^\s"'`()<>[\]{},;]*/)?.[0] ?? marker)
    }
  }
  return out
}

function isInsideEmbeds(file: string): boolean {
  const rel = relative(EMBED_DIR, file)
  return rel !== '' && !rel.startsWith('..') && !relative(join('/', EMBED_DIR), join('/', file)).startsWith('..')
}

function isSeam(file: string): boolean {
  return normalize(file) === SEAM_FILE
}

const lineOf = (text: string, offset: number) => text.slice(0, offset).split('\n').length
const report = (v: string[]) => `network fence found ${v.length} violation(s):\n${v.join('\n')}`

/** Code leg matcher, pure, so it can be exercised without touching src/. */
function scanCodeText(text: string, label: string, insideEmbeds: boolean, atSeam = false): string[] {
  const out: string[] = []
  for (const [name, pattern] of FORBIDDEN_ALWAYS) {
    const hit = pattern.exec(text)
    if (hit) out.push(`${label}:${lineOf(text, hit.index)}: forbidden network primitive ${name}`)
  }
  for (const [name, pattern] of FORBIDDEN_AT_SEAM_ONLY) {
    const hit = pattern.exec(text)
    if (hit && !atSeam) out.push(`${label}:${lineOf(text, hit.index)}: ${name} is allowed only in ${SEAM_FILE}`)
  }
  for (const hit of text.matchAll(HTTPS_LITERAL)) {
    const at = `${label}:${lineOf(text, hit.index ?? 0)}`
    const host = hostOf(hit[0])
    if (!isAllowedHost(host)) {
      out.push(`${at}: https:// origin ${hit[0]} is not on the allow-list`)
      continue
    }
    const where: Array<'embeds' | 'seam'> = allowedLocationsFor(host)
    const here = [...(insideEmbeds ? ['embeds' as const] : []), ...(atSeam ? ['seam' as const] : [])]
    if (!where.some((w) => here.includes(w))) {
      out.push(`${at}: allow-listed origin ${hit[0]} written outside ${where.map((w) => (w === 'seam' ? SEAM_FILE : `${EMBED_DIR}/`)).join(' or ')}`)
    }
  }
  return out
}

/** Judge (a): a url key's WHOLE value must be an absolute https: URL on the allow-list. */
function endpointViolations(value: string, key: string, path: string, file: string): string[] {
  const at = `${file}: ${path} (key "${key}")`
  let parsed: URL
  try {
    parsed = new URL(value)
  } catch {
    return [`${at} holds ${JSON.stringify(value)}, which is not a parseable absolute URL`]
  }
  if (parsed.protocol !== 'https:') {
    return [`${at} holds ${JSON.stringify(value)} on protocol ${parsed.protocol}; only https: is allowed`]
  }
  const host = parsed.hostname.toLowerCase().replace(/\.$/, '')
  return isAllowedHost(host) ? [] : [`${at} endpoint ${value} sits on host ${host}, off the allow-list`]
}

/** Data leg matcher, pure: walks parsed JSON and judges every non-prose string. */
function scanJsonValue(value: unknown, key: string, path: string, file: string): string[] {
  if (typeof value === 'string') {
    if (PROSE_KEYS.includes(key)) return []
    const at = `${file}: ${path} (key "${key}")`
    // Judge (b) covers every non-prose string, url keys included. The host is printed so
    // an (unparseable) host is visible in the message, not just felt in the verdict.
    const origins = originsIn(value)
      .map((origin) => ({ origin, host: hostOf(origin) }))
      .filter(({ host }) => !isAllowedHost(host))
      .map(({ origin, host }) => `${at} origin ${origin} is on host ${host}, off the allow-list`)
    return isUrlKey(key) ? [...endpointViolations(value, key, path, file), ...origins] : origins
  }
  if (Array.isArray(value)) return value.flatMap((item, i) => scanJsonValue(item, key, `${path}[${i}]`, file))
  if (value !== null && typeof value === 'object') {
    return Object.entries(value).flatMap(([childKey, child]) => scanJsonValue(child, childKey, `${path}/${childKey}`, file))
  }
  return []
}

function dataFileViolations(file: string): string[] {
  let tree: unknown
  try {
    tree = JSON.parse(readFileSync(file, 'utf8'))
  } catch (error) {
    return [`${file}: unreadable or will not parse as JSON: ${String(error)}`]
  }
  return scanJsonValue(tree, '', '', file)
}

/** Every src/ source file, normalised to a forward-slash relative path. */
function codeFiles(): string[] {
  return readDir(SRC_DIR, 'source files to scan')
    .filter((f) => CODE_EXT.includes(extname(f)))
    .map((f) => normalize(f))
    .sort()
}

describe('network fence', () => {
  it('code leg: no unsanctioned network use in any src/ source file', () => {
    const files = codeFiles()
    expect(files.length, `no ${CODE_EXT.join('/')} files under ${SRC_DIR}/ -- refuses to pass blind`).toBeGreaterThan(0)
    const violations = files.flatMap((f) => scanCodeText(readFileSync(f).toString('latin1'), f, isInsideEmbeds(f), isSeam(f)))
    expect(violations, report(violations)).toEqual([])
  })

  // File law: the same matcher over every shipped TEXT file under src/, whatever its extension.
  // The code leg owns CODE_EXT and the data legs own src/data/, so both sets are DROPPED here
  // rather than re-judged under the wrong rules -- one matcher, one message format, no double scan.
  // Honest limits, written as decisions and not surprises: this sweep is a DENY-list, so unknown and missing
  // extensions are swept as text, so .xml, .csv and extensionless files are inside the law -- and only the kinds
  // named in BINARY_EXT are excluded (src/assets/hero.png is one of them, by content-kind, not by path).
  // The accepted cost of a deny-list is named: an unlisted BINARY extension read as text may redden on asset
  // bytes, and an extensionless machine dropping (.DS_Store) rides the sweep too -- a red from either is loud,
  // not silent, and the fix is to name the kind into BINARY_EXT, never to widen the list of exempted kinds.
  // An http:// origin in a text file is still outside the https-only HTTPS_LITERAL matcher; widening MARKERS to
  // http:// is parked with the Phase-C scheme-agnostic extractor (### Step B2), not carded separately, because a
  // bare widening reddens by design on the www.w3.org namespace URIs the two bundled SVGs carry, and closing it
  // right is the extractor itself. A plant inside src/data/ is judged by the data legs, with their parsed-JSON
  // prose-key rules, not here.
  it('file law: every shipped text file under src/ outside src/data/ is host-checked whatever its extension', () => {
    const files = readDir(SRC_DIR, 'text files to host-check')
      .map((f) => normalize(f))
      .filter((f) => !CODE_EXT.includes(extname(f)))
      .filter((f) => !f.startsWith(`${DATA_DIR}/`))
      .filter((f) => !BINARY_EXT.includes(extname(f)))
      .sort()
    expect(files.length, `no shipped non-code, non-data file under ${SRC_DIR}/ outside ${DATA_DIR}/ -- refuses to pass blind`).toBeGreaterThan(0)
    const violations = files.flatMap((f) => scanCodeText(readFileSync(f).toString('latin1'), f, isInsideEmbeds(f), isSeam(f)))
    expect(violations, report(violations)).toEqual([])
  })

  it('data leg: every endpoint in src/data/**/*.json is an allow-listed https: host', () => {
    const files = readDir(DATA_DIR, 'data files to host-check').filter((f) => f.endsWith('.json')).sort()
    expect(files.length, `no .json files under ${DATA_DIR}/ -- refuses to pass blind`).toBeGreaterThan(0)
    const violations = files.flatMap(dataFileViolations)
    expect(violations, report(violations)).toEqual([])
  })

  // --- the three groups, and nothing else -------------------------------------------------

  it('the allow-list is exactly the three groups the owner ruled', () => {
    expect([...ALLOWED_HOSTS].sort()).toEqual(
      ['i.ytimg.com', 'youtube-nocookie.com', 'youtube.com', 'youtu.be', 'youtubeusercontent.com', 'zekr.theredsea.top'].sort(),
    )
    // A parent or a suffix of a listed host is not on the list.
    expect(isAllowedHost('theredsea.top')).toBe(false)
    expect(isAllowedHost('zekr.theredsea.attacker.net')).toBe(false)
    expect(isAllowedHost('youtube.co')).toBe(false)
    expect(isAllowedHost('notyoutube.com')).toBe(false)
    expect(isAllowedHost('.youtube.com')).toBe(false)
    expect(isAllowedHost('..youtube.com')).toBe(false)
    expect(isAllowedHost('i.ytimg.com')).toBe(true)
    expect(isAllowedHost('zekr.theredsea.top')).toBe(true)
  })

  it('no platform that left the product appears anywhere in src/ or tests/, case-insensitively', () => {
    // Built by concatenation so this file cannot trip its own ban. The owner's instruction was a
    // case-insensitive search returning zero, so the token must not be written out even here.
    const GONE = ['tik' + 'tok', 'dou' + 'yin']
    const files = [...codeFiles(), ...readDir('tests', 'tests to scan').filter((f) => f.endsWith('.ts')).map((f) => normalize(f))]
    expect(files.length).toBeGreaterThan(0)
    const hits = files.flatMap((f) => {
      const text = readFileSync(f).toString('latin1').toLowerCase()
      return GONE.filter((b) => text.includes(b)).map((b) => `${f}: ${b}`)
    })
    expect(hits, `a removed platform is back in the code: ${hits.join(', ')}`).toEqual([])
  })

  it('no platform that left the product appears in the project docs either', () => {
    // AI_RULES.md and README.md are the documents a future contributor reads first. The word
    // surviving there is how it comes back in code.
    const GONE = ['tik' + 'tok', 'dou' + 'yin']
    const docs = ['AI_RULES.md', 'README.md', 'NOTICE', 'index.html', 'capacitor.config.ts'].filter((f) => existsSync(f))
    expect(docs).toContain('AI_RULES.md')
    const hits = docs.flatMap((f) => {
      const text = readFileSync(f, 'utf8').toLowerCase()
      return GONE.filter((b) => text.includes(b)).map((b) => `${f}: ${b}`)
    })
    expect(hits, `the removed platform is back in the docs: ${hits.join(', ')}`).toEqual([])
  })

  // --- the seam is the only owner of the feed origin --------------------------------------

  it('the seam exists, owns the feed endpoint literal, and owns it alone', () => {
    expect(existsSync(SEAM_FILE), `${SEAM_FILE} is missing -- the one file allowed to name the feed origin is gone`).toBe(true)
    const seam = readFileSync(SEAM_FILE, 'utf8')
    expect(seam).toContain(FEED_ENDPOINT)
    expect((seam.match(new RegExp(FEED_ENDPOINT.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) ?? []).length).toBe(1)
    const files = codeFiles()
    const owners = files.filter((f) => readFileSync(f).toString('latin1').includes(FEED_HOST))
    expect(owners.map((f) => relative('.', f))).toEqual([SEAM_FILE])
  })

  it('the feed endpoint is never addressed by a bare IP address or a host header', () => {
    const sources = codeFiles().map((f) => [f, readFileSync(f, 'utf8')] as const)
    const data = readDir(DATA_DIR, 'data').filter((f) => f.endsWith('.json')).map((f) => [f, readFileSync(f, 'utf8')] as const)
    const IP_ORIGIN = /\bhttps?:\/\/\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?\b/g
    for (const [f, src] of sources) expect(src.match(IP_ORIGIN) ?? [], f).toEqual([])
    for (const [f, d] of data) expect(d.match(IP_ORIGIN) ?? [], f).toEqual([])
    // Host-header request shaping is a server-side concern; nothing in the app sets one.
    for (const [f, src] of sources) expect(src, f).not.toMatch(/\bHost\s*:/)
  })

  it('no file under src/ imports a feed list at build time', () => {
    // Item 4 of the owner's ruling: the full list is fetched at runtime and never bundled. The
    // one failure mode is a future card that "helpfully" restores a static import of a
    // multi-megabyte list, which would ship in the APK and freeze the app on one day's build.
    // `[^;]` alone would span newlines and flag any import whose statement merely reaches
    // across a line containing "reels.json" in a string — measured false positive.
    const importers = codeFiles().filter((f) => /import[^;'"\n]*['"][^'"\n]*\/reels\.json['"]/.test(readFileSync(f, 'utf8')))
    expect(importers.map((f) => relative('.', f))).toEqual([])
  })

  it('the bundled sample stays small: about 30 clips, never the full list', () => {
    const samplePath = join(DATA_DIR, 'reels.sample.json')
    expect(existsSync(samplePath), `${samplePath} is missing -- the shipped first-run fallback is gone`).toBe(true)
    const doc = JSON.parse(readFileSync(samplePath, 'utf8')) as { reels?: unknown[] }
    expect(Array.isArray(doc.reels), 'the sample has no reels array').toBe(true)
    expect(doc.reels?.length ?? 0).toBeGreaterThan(0)
    expect(doc.reels?.length ?? 0).toBeLessThanOrEqual(60)
    // The sample must actually reach the bundle, through exactly one module: the data entry
    // point owns the JSON import, the seam owns everything that uses it. Two owners means a
    // second copy of the fallback can drift.
    const sampleImporters = codeFiles().filter((f) => /from\s+['"][^'"]*reels\.sample\.json['"]/.test(readFileSync(f, 'utf8')))
    expect(sampleImporters.map((f) => relative('.', f))).toEqual([DATA_ENTRY_FILE])
    const seam = readFileSync(SEAM_FILE, 'utf8')
    expect(seam).toContain("from '../data/source'")
    expect(seam).toContain('bundledSample')
  })

  // every code file outside src/lib/cap/ is inside this law now - pages and components included, any spelling.
  // The claimant is this leg's own title (R-38): it has always said "pages", while the filter below narrowed
  // the region to src/lib/ minus cap/. B37's ruling decides the mismatch -- the promise does not shrink to fit
  // the filter, the filter grows to keep the promise -- so exactly one conjunct is deleted here and the title
  // bytes stay untouched. cap/ remains the SOLE exempt home: it is the native bridge, and cap/settingsStore.ts
  // plus cap/feedStore.ts are the only files in src/ whose job is to hold these globals (measured at this base:
  // the word census anywhere else under src/ is ZERO, which is why the widened law sweeps no product byte).
  // Widening costs no traversal because codeFiles() already walks all of src/ for CODE_EXT. The pattern is
  // word-boundary, so dot form, bracket form (localStorage['x']), a globalThis['localStorage'] read and an
  // aliased const all name the same violation -- a spelling is not a defence. src/components/ does not exist
  // at this base (measured); when B42 lands it, this leg sees it with no further act.
  it('storage lives behind src/lib/cap/, so pages cannot touch platform globals', () => {
    const files = codeFiles().filter((f) => !f.startsWith('src/lib/cap/'))
    const offenders = files.filter((f) => /\b(localStorage|indexedDB|sessionStorage)\b/.test(readFileSync(f, 'utf8')))
    expect(offenders.map((f) => relative('.', f))).toEqual([])
  })

  // --- teeth -------------------------------------------------------------------------------

  it('teeth (code): a planted network call is reported', () => {
    const planted = scanCodeText(`const p = fetch('https://example.com/x')`, 'planted.ts', false)
    expect(planted.some((v) => v.includes('fetch(') && v.includes(SEAM_FILE))).toBe(true)
    expect(planted.some((v) => v.includes('not on the allow-list'))).toBe(true)
    for (const snippet of ['new XMLHttpRequest()', "import axios from 'axios'",
      'new WebSocket("wss://example.com")', 'navigator.sendBeacon("/beacon")', 'new EventSource("/events")',
      "import('./big-list.json')"]) {
      expect(scanCodeText(snippet, 'planted.ts', false).length, snippet).toBeGreaterThan(0)
      // Even at the seam: the seam may fetch, nothing more.
      expect(scanCodeText(snippet, SEAM_FILE, false, true).length, snippet).toBeGreaterThan(0)
    }
  })

  it('teeth (code): fetch( is allowed at the seam and banned everywhere else', () => {
    expect(scanCodeText("const r = await fetch('https://zekr.theredsea.top/reels.json')", SEAM_FILE, false, true)).toEqual([])
    const elsewhere = scanCodeText("const r = await fetch('https://www.youtube.com/x')", join('src', 'lib', 'embeds', 'player.ts'), true, false)
    expect(elsewhere.length).toBe(1)
    expect(elsewhere[0]).toContain(SEAM_FILE)
  })

  it('teeth (code): each host is bound to its location', () => {
    const feed = "const u = 'https://zekr.theredsea.top/reels.json'"
    expect(scanCodeText(feed, SEAM_FILE, false, true)).toEqual([])
    expect(scanCodeText(feed, join('src', 'pages', 'Feed.tsx'), false, false).length).toBe(1)
    expect(scanCodeText(feed, join('src', 'lib', 'embeds', 'player.ts'), true, false).length).toBe(1)

    const yt = "const u = 'https://www.youtube.com/watch?v=example'"
    expect(scanCodeText(yt, join('src', 'lib', 'embeds', 'player.ts'), true, false)).toEqual([])
    expect(scanCodeText(yt, SEAM_FILE, false, true).length).toBe(1)

    const poster = "const p = 'https://i.ytimg.com/vi/example/hqdefault.jpg'"
    expect(scanCodeText(poster, SEAM_FILE, false, true).length).toBe(1)
    expect(scanCodeText(poster, join('src', 'pages', 'Feed.tsx'), false, false).length).toBe(1)

    expect(scanCodeText("const h = 'https://hackertube.org'", 'attribution.ts', true).length).toBe(1)
  })

  it('teeth (data): a url key is judged whole AND scanned for nested origins', () => {
    const at = (key: string, value: string) => scanJsonValue({ [key]: value }, '', '', 'planted.json')
    // Judge (a): the whole value must be an absolute https: URL.
    expect(at('url', 'http://evil.example/x.mp4').length).toBe(2) // (a) protocol + (b) origin
    expect(at('url', 'evil.example/x.mp4').length).toBe(1)
    expect(at('url', '//evil.example/x.mp4').length).toBe(1)
    expect(at('url', 'file:///etc/passwd').length).toBe(1)
    expect(at('url', 'data:text/plain,hi').length).toBe(1)
    expect(at('clipUrl', '').length).toBe(1)
    expect(at('embedUrl', 'http://www.youtube-nocookie.com/x').length).toBe(1) // (a) only: the host is allow-listed
    // Judge (a) host rule: exact host and real subdomains pass, suffix spoofs do not.
    expect(at('url', 'https://youtube.com/x')).toEqual([])
    expect(at('url', 'https://www.youtube.com/x')).toEqual([])
    expect(at('embedUrl', 'https://www.youtube-nocookie.com/x')).toEqual([])
    expect(at('url', 'https://zekr.theredsea.top/reels.json')).toEqual([])
    expect(at('posterUrl', 'https://i.ytimg.com/vi/example/hqdefault.jpg')).toEqual([])
    expect(at('url', 'https://theredsea.top/reels.json').length).toBe(2)
    // A url key whose host is off-list is caught TWICE, once per judge, so the two
    // messages below differ on purpose: (a) names the parsed endpoint host, (b) the origin.
    expect(at('url', 'https://youtube.com.attacker.net/x').length).toBe(2)
    expect(at('url', 'https://youtube.com.attacker.net/x').some((v) => v.includes('sits on host youtube.com.attacker.net'))).toBe(true)
    expect(at('url', 'https://youtube.com.attacker.net/x').some((v) => v.includes('origin https://youtube.com.attacker.net/x is on host youtube.com.attacker.net'))).toBe(true)
    expect(at('url', 'https://notyoutube.com/x').length).toBe(2)
    // GUARD 1: a host already dotted off the root is not a subdomain of the allow-list.
    expect(at('url', 'https://.youtube.com/x').length).toBe(2)
    expect(at('url', 'https://..youtube.com/x').length).toBe(2)
    // Judge (b) on the same value: a valid host must not vouch for an embedded one.
    expect(at('url', 'https://www.youtube.com/watch?v=1&u=https://evil.example/x').length).toBe(1)
    // GUARD 2: the nested http: form bites too, even under an allowed https: host.
    expect(at('url', 'https://www.youtube.com/watch?v=1&u=http://evil.example/x').length).toBe(1)
    // Named probe, recorded as a KNOWN GAP and pinned here so it cannot be forgotten:
    // a protocol-relative u=//evil.example/x is seen by neither marker, so it stays green.
    // Backlog with the Phase C extractor -- when that extractor lands, this line must flip
    // to expect a violation. The code leg likewise still misses a nested origin inside
    // an allow-listed location (guard 3, untouched in this card by instruction).
    expect(scanJsonValue({ url: 'https://www.youtube.com/watch?v=1&u=//evil.example/x' }, '', '', 'p.json')).toEqual([])
    expect(at('url', 'https://www.youtube.com/watch?v=1&u=https://youtube.com.attacker.net/x').length).toBe(1)
    expect(at('url', 'https://www.youtube.com/watch?v=1&u=https://www.youtube-nocookie.com/x')).toEqual([])
    // A value that cannot be parsed at fails BOTH judges, and hostOf's (unparseable)
    // label is live code on the origin path, not a branch hidden behind a filter.
    const broken = at('url', 'https://|')
    expect(broken.length).toBe(2)
    expect(broken.some((v) => v.includes('not a parseable absolute URL'))).toBe(true)
    expect(broken.some((v) => v.includes('is on host (unparseable) https://|'))).toBe(true)
    // Prose is exempt by key name, and only by key name: the same string under url is
    // an endpoint, and the exempt name must be the key that bears the string.
    expect(scanJsonValue({ note: 'Derived from HackerTube (https://hackertube.org)' }, '', '', 'p.json')).toEqual([])
    expect(scanJsonValue({ license: 'ODC-By (https://opendatacommons.org)' }, '', '', 'p.json')).toEqual([])
    expect(scanJsonValue({ license: { text: 'ODC-By (https://opendatacommons.org)' } }, '', '', 'p.json').length).toBe(1)
    expect(at('url', 'https://hackertube.org').length).toBe(2)
    // Non-url non-prose keys keep the origin scan only: never asked to be absolute URLs.
    expect(scanJsonValue({ title: 'watch https://evil.example/x' }, '', '', 'p.json').length).toBe(1)
    expect(scanJsonValue({ title: 'a relative path/to/x.mp4' }, '', '', 'p.json')).toEqual([])
    expect(scanJsonValue({ id: 'https://%zz' }, '', '', 'p.json').length).toBe(1)
  })

  it('teeth (data): the real sample and the feed tombstone are both clean', () => {
    const files = readDir(DATA_DIR, 'data').filter((f) => f.endsWith('.json')).sort()
    expect(files.length).toBeGreaterThan(0)
    for (const f of files) expect(dataFileViolations(f), f).toEqual([])
  })
})
