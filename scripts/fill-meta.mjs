#!/usr/bin/env node
// Curation-time helper: fill `title` and `channel` for YouTube reels using the
// public oEmbed endpoint. No API key, no scraping. Run it by hand when you add
// reels:
//
//   node scripts/fill-meta.mjs [path/to/reels.json]
//
// Only YouTube reels resolve: a row whose `platform` is anything else is counted as
// skipped and left untouched (curate those fields yourself). Entries that fail to
// resolve are reported and left untouched.
// The file is rewritten atomically and only if at least one field changed.

import { readFile, writeFile, rename } from 'node:fs/promises';
import path from 'node:path';

const target = path.resolve(process.argv[2] ?? 'src/data/reels.json');
const DELAY_MS = 300; // be polite to the endpoint

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function oembed(url) {
  const endpoint = `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`;
  const res = await fetch(endpoint, { headers: { accept: 'application/json' } });
  if (!res.ok) throw new Error(`oEmbed ${res.status}`);
  return res.json();
}

const doc = JSON.parse(await readFile(target, 'utf8'));
const reels = Array.isArray(doc.reels) ? doc.reels : [];
if (!reels.length) {
  console.log(`${target}: no reels to fill.`);
  process.exit(0);
}

let changed = 0;
let skipped = 0;
let failed = 0;

for (const reel of reels) {
  if (reel.platform !== 'youtube' || !reel.url) {
    skipped++;
    continue;
  }
  try {
    const meta = await oembed(reel.url);
    const title = (meta.title ?? '').trim();
    const channel = (meta.author_name ?? '').trim();
    if (title && title !== reel.title) {
      reel.title = title;
      changed++;
    }
    if (channel && channel !== reel.channel) {
      reel.channel = channel;
      changed++;
    }
    if (!reel.id && meta.video_id) reel.id = meta.video_id;
  } catch (err) {
    failed++;
    console.warn(`  ! ${reel.id ?? reel.url}: ${err.message}`);
  }
  await sleep(DELAY_MS);
}

if (changed > 0) {
  const tmp = `${target}.tmp`;
  await writeFile(tmp, `${JSON.stringify(doc, null, 2)}\n`, 'utf8');
  await rename(tmp, target);
}

console.log(
  `${target}: ${reels.length} reels, ${changed} field(s) updated, ` +
    `${skipped} skipped (non-YouTube), ${failed} failed.`,
);
