// Step A12 -- the deny-by-default network fence. One fence, three scopes (PLAN.md SCOPE
// RULING + CARD-DEFECT-A12, as amended by h-zekr's 02:06Z and 02:14Z corrections): a
// rule can only judge what it is about.
//   code  src/**/{.ts,.tsx,.js,.jsx} only: no network primitive, no literal https://
//         origin; the three hosts below count only inside src/lib/embeds/, a dir that
//         does not exist yet, so a zero-embed tree must pass. JSON is never scanned.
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

import { readdirSync, readFileSync } from 'node:fs'
import { extname, join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

const SRC_DIR = 'src'
const DATA_DIR = join('src', 'data')
const EMBED_DIR = join('src', 'lib', 'embeds')
const CODE_EXT = ['.ts', '.tsx', '.js', '.jsx']
const ALLOWED_HOSTS = ['youtube.com', 'youtube-nocookie.com', 'tiktok.com']
const PROSE_KEYS = ['note', 'attribution', 'notice', 'license', 'source', 'description', 'comment']
// A literal https:// origin, as the card writes it: stops at quotes, brackets, commas.
const HTTPS_LITERAL = /https:\/\/[^\s"'`()<>[\]{},;]+/g
const MARKERS = ['https://', 'http://']
const FORBIDDEN: ReadonlyArray<readonly [string, RegExp]> = [
  ['fetch(', /\bfetch\s*\(/], ['XMLHttpRequest', /XMLHttpRequest/], ['axios', /\baxios\b/],
  ['WebSocket', /WebSocket/], ['navigator.sendBeacon', /navigator\s*\.\s*sendBeacon/],
  ['new EventSource', /new\s+EventSource/],
]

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
 * u=//evil.example/x is still invisible here, and so is a nested origin inside a
 * src/lib/embeds/ file on the code leg, where allow-listed hosts are permitted.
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

const lineOf = (text: string, offset: number) => text.slice(0, offset).split('\n').length
const report = (v: string[]) => `network fence found ${v.length} violation(s):\n${v.join('\n')}`

/** Code leg matcher, pure, so it can be exercised without touching src/. */
function scanCodeText(text: string, label: string, insideEmbeds: boolean): string[] {
  const out: string[] = []
  for (const [name, pattern] of FORBIDDEN) {
    const hit = pattern.exec(text)
    if (hit) out.push(`${label}:${lineOf(text, hit.index)}: forbidden network primitive ${name}`)
  }
  for (const hit of text.matchAll(HTTPS_LITERAL)) {
    const at = `${label}:${lineOf(text, hit.index ?? 0)}`
    if (!isAllowedHost(hostOf(hit[0]))) out.push(`${at}: https:// origin ${hit[0]} is not on the embed allow-list`)
    else if (!insideEmbeds) out.push(`${at}: allow-listed origin ${hit[0]} outside ${EMBED_DIR}/`)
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

describe('network fence', () => {
  it('code leg: no unsanctioned network use in any src/ source file', () => {
    const files = readDir(SRC_DIR, 'source files to scan').filter((f) => CODE_EXT.includes(extname(f))).sort()
    expect(files.length, `no ${CODE_EXT.join('/')} files under ${SRC_DIR}/ -- refuses to pass blind`).toBeGreaterThan(0)
    const violations = files.map((f) => scanCodeText(readFileSync(f).toString('latin1'), f, isInsideEmbeds(f))).flat()
    expect(violations, report(violations)).toEqual([])
  })

  it('data leg: every endpoint in src/data/**/*.json is an allow-listed https: host', () => {
    const files = readDir(DATA_DIR, 'data files to host-check').filter((f) => f.endsWith('.json')).sort()
    expect(files.length, `no .json files under ${DATA_DIR}/ -- refuses to pass blind`).toBeGreaterThan(0)
    const violations = files.flatMap(dataFileViolations)
    expect(violations, report(violations)).toEqual([])
  })

  it('teeth (code): a planted network call is reported', () => {
    const planted = scanCodeText(`const p = fetch('https://example.com/x')`, 'planted.ts', false)
    expect(planted.some((v) => v.includes('forbidden network primitive fetch('))).toBe(true)
    expect(planted.some((v) => v.includes('not on the embed allow-list'))).toBe(true)
    for (const snippet of ['new XMLHttpRequest()', "import axios from 'axios'",
      'new WebSocket("wss://example.com")', 'navigator.sendBeacon("/beacon")', 'new EventSource("/events")']) {
      expect(scanCodeText(snippet, 'planted.ts', false).length, snippet).toBeGreaterThan(0)
    }
  })

  it('teeth (code): the allow-list is location-bound to src/lib/embeds/', () => {
    const yt = "const u = 'https://www.youtube.com/watch?v=example'"
    expect(scanCodeText(yt, 'known-embed.ts', true)).toEqual([])
    expect(scanCodeText(yt, 'outside-embeds.ts', false).length).toBe(1)
    expect(scanCodeText("const t = 'https://www.tiktok.com/@acme/video/1'", 'known-embed.ts', true)).toEqual([])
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
    // A url key whose host is off-list is caught TWICE, once per judge, so the two
    // messages below differ on purpose: (a) names the parsed endpoint host, (b) the origin.
    expect(at('url', 'https://youtube.com.attacker.net/x').length).toBe(2)
    expect(at('url', 'https://youtube.com.attacker.net/x').some((v) => v.includes('sits on host youtube.com.attacker.net'))).toBe(true)
    expect(at('url', 'https://youtube.com.attacker.net/x').some((v) => v.includes('origin https://youtube.com.attacker.net/x is on host youtube.com.attacker.net'))).toBe(true)
    expect(at('url', 'https://notyoutube.com/x').length).toBe(2)
    expect(at('url', 'https://i.ytimg.com/x').length).toBe(2)
    expect(at('thumbUrl', 'https://i.ytimg.com/x').length).toBe(2) // a *Url key, same bar
    // GUARD 1: a host already dotted off the root is not a subdomain of the allow-list.
    expect(isAllowedHost('.youtube.com')).toBe(false)
    expect(isAllowedHost('..youtube.com')).toBe(false)
    expect(isAllowedHost('youtube.com')).toBe(true)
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
    // src/lib/embeds/ (guard 3, untouched in this card by instruction).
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
    expect(scanJsonValue({ comment: 'https://tiktok.com' }, '', '', 'p.json')).toEqual([])
    expect(at('url', 'https://hackertube.org').length).toBe(2)
    // Non-url non-prose keys keep the origin scan only: never asked to be absolute URLs.
    expect(scanJsonValue({ title: 'watch https://evil.example/x' }, '', '', 'p.json').length).toBe(1)
    expect(scanJsonValue({ title: 'a relative path/to/x.mp4' }, '', '', 'p.json')).toEqual([])
    expect(scanJsonValue({ id: 'https://%zz' }, '', '', 'p.json').length).toBe(1)
  })
})
