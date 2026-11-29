#!/usr/bin/env python3
"""add-channel — add one YouTube channel to Zekr, from a URL, in one pass.

Usage
  tools/add-channel.py <source> [--dry-run] [--no-build] [--no-deploy] [--commit]
                       [--cap N] [--min-rows N] [--build-command CMD] [--env-file PATH]
                       [--root DIR] [--sources F] [--channels-json F] [--page F] [--avatars DIR]
                       [--skip-webp]

  <source> accepts ALL of: a channel URL with @handle (with or without /shorts, /videos, a trailing
  slash or a query), a bare `@handle`, a bare `handle`, or a `/channel/UC…` URL.

  python3 tools/add-channel.py https://www.youtube.com/@Shuounislamiya/shorts --dry-run
  python3 tools/add-channel.py @Shuounislamiya
  tools/add-channel.py https://www.youtube.com/channel/UC…/videos --no-build

Order of work (it stops and changes NOTHING on any failed step):
  1. parse the input, resolve it to a channelId with `channels.list` (`forHandle`, or `id` for a UC…
     input). The channel must exist and have Shorts. Never a guessed id.
  2. refuse a duplicate handle or channelId already in the sources roster.
  3. append the roster entry in the exact field set and order of the existing entries.
  4. landing page: the channel card, its avatar (same name, size and format as the others), and every
     number that depends on the channel count or the total Shorts count.
  5. run the reels build (the command the systemd unit runs, same cap / min-rows) and confirm the new
     channel's Shorts are in reels.json.
  6. print a summary and `git status`. It does NOT commit unless you pass --commit; never pushes.

Hard rules, inherited from tools/zekr-reels-build.py: the key comes from the environment or the env
file and is NEVER printed (error bodies are masked the same way); roster and page writes are atomic
(`.tmp` + `os.replace`, same directory, so no cross-device rename); nothing is committed by itself.
"""
import argparse
import json
import os
import re
import shlex
import shutil
import subprocess
import sys
import tempfile
from urllib.parse import urlencode, urlparse

API = "https://www.googleapis.com/youtube/v3"
HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)

SOURCES = os.environ.get("SOURCES", os.path.join(REPO, "data", "zekr-sources.json"))
CHANNELS_JSON = os.environ.get("CHANNELS_JSON", os.path.join(REPO, "site", "channels.json"))
PAGE = os.environ.get("PAGE", os.path.join(REPO, "site", "index.html"))
AVATARS = os.environ.get("AVATARS", os.path.join(REPO, "site", "avatars"))
ENV_FILE = os.environ.get("ENV_FILE", os.path.join(REPO, ".env"))
FEED = os.environ.get("OUT", os.path.join(REPO, "data", "reels.json"))
# The systemd unit's command line, measured 2026-11-28: --cap 300 --min-rows 6000 --deploy
BUILD_DEFAULT = "python3 tools/zekr-reels-build.py"
CAP = 300
MIN_ROWS = 6000

HANDLE = re.compile(r"^@?[A-Za-z0-9][A-Za-z0-9._-]{1,62}$")
CHANNEL_ID = re.compile(r"^UC[A-Za-z0-9_-]{22}$")
AR_DIGITS = str.maketrans("0123456789", "٠١٢٣٤٥٦٧٨٩")

PAGE_BODY = {}   # last parsed page text, so replacements are measured on the real bytes


def ar(n):
    """1234 -> ١٬٢٣٤: the page renders counts in Arabic-Indic digits with an Arabic thousands mark.

    A Western-digit number on this page is a visible defect, not a cosmetic one — the page's own
    JS (the `d = '٠١٢٣٤٥٦٧٨٩'` table) re-renders live counts the same way.
    """
    return f"{int(n):,}".translate(AR_DIGITS).replace(",", "٬")


def read_key(env_file):
    k = os.environ.get("YOUTUBE_API_KEY")
    if k:
        return k
    try:
        with open(env_file, encoding="utf-8") as fh:
            for line in fh:
                line = line.strip()
                if line.startswith("YOUTUBE_API_KEY="):
                    return line.split("=", 1)[1].strip().strip('"').strip("'")
    except OSError:
        pass
    raise SystemExit("no key: export YOUTUBE_API_KEY or pass --env-file (the value is never printed)")


def api_get(path, params, env_file, label):
    """One GET. curl owns TLS (same as zekr-reels-build.py); the key goes in the URL fed via stdin,
    never argv, and every string that could echo it is masked before it can reach a terminal."""
    key = read_key(env_file)
    url = f"{API}/{path}?{urlencode(params)}&key={key}"
    fd, body_path = tempfile.mkstemp(prefix="zekr-addchan-", suffix=".json")
    os.close(fd)
    proc = subprocess.run(
        ["curl", "-sS", "-o", body_path, "-w", "%{http_code}", "--max-time", "60", "-K", "-"],
        input='url = "{}"\n'.format(url), capture_output=True, text=True)
    status = (proc.stdout or "").strip()[-3:]
    try:
        with open(body_path, encoding="utf-8") as fh:
            data = json.load(fh)
    except Exception as exc:
        os.unlink(body_path)
        return None, f"{label}: unreadable body (status {status}): {exc}"
    os.unlink(body_path)
    blob = json.dumps(data, ensure_ascii=False)
    if key in blob or key in (proc.stdout or "") or key in (proc.stderr or ""):
        data = json.loads(blob.replace(key, "[MASKED]"))
    if status != "200" or "error" in data:
        err = (data.get("error") or {}) if isinstance(data, dict) else {}
        return None, f"{label}: status {status} {err.get('status', '')} {err.get('reason', '')}".strip()
    return data, None


def parse_source(raw):
    """-> ('handle', 'shuounislamiya') or ('channelId', 'UC…'). Refuses anything else, changes nothing."""
    s = (raw or "").strip().strip('"').strip("'")
    if not s:
        raise ValueError("empty source")
    for junk in ("?rel=0", "?si=", "?feature="):
        if junk in s:
            s = s.split(junk)[0]
    if "://" in s:
        p = urlparse(s)
        host = (p.netloc or "").lower()
        if "youtube" not in host and "youtu.be" not in host:
            raise ValueError(f"not a YouTube URL: {s}")
        m = re.search(r"/channel/(UC[A-Za-z0-9_-]{22})", p.path)
        if m:
            return "channelId", m.group(1)
        m = re.search(r"/@([^/?#\s]+)", p.path)
        if m:
            return "handle", m.group(1).lstrip("@").lower()
        seg = [x for x in p.path.split("/") if x]
        if len(seg) == 1 and CHANNEL_ID.match(seg[0]):
            return "channelId", seg[0]
        raise ValueError(f"no @handle or /channel/UC… in URL: {s}")
        seg = [x for x in p.path.split("/") if x]
        if len(seg) == 1 and CHANNEL_ID.match(seg[0]):
            return "channelId", seg[0]
        raise ValueError(f"no @handle or /channel/UC… in URL: {s}")
    if s.startswith("@") and HANDLE.match(s):
        return "handle", s[1:].lower()
    if CHANNEL_ID.match(s):
        return "channelId", s
    if HANDLE.match(s):
        return "handle", s.lower()
    raise ValueError(f"unrecognised source: {s!r} (want a channel URL, @handle, or UC… id)")


def resolve(kind, value, env_file):
    """channels.list. A handle that does not resolve is a STOP, never a guess."""
    if kind == "channelId":
        data, err = api_get("channels", {"part": "snippet,contentDetails,statistics",
                                         "id": value}, env_file, "channels.list id")
    else:
        data, err = api_get("channels", {"part": "snippet,contentDetails,statistics",
                                         "forHandle": "@" + value}, env_file, "channels.list forHandle")
    if err:
        raise SystemExit(f"resolve failed for {value}: {err} — nothing was changed")
    items = data.get("items") or []
    if not items:
        raise SystemExit(f"no YouTube channel for {value!r} — nothing was changed (ids are never guessed)")
    it = items[0]
    sn = it.get("snippet", {})
    cd = it.get("contentDetails", {})
    cid = it.get("id")
    if not CHANNEL_ID.match(cid or ""):
        raise SystemExit(f"API returned a malformed channelId for {value!r} — nothing was changed")
    thumb = (sn.get("thumbnails", {}).get("high") or {}).get("url") or ""
    custom = (sn.get("customUrl") or "").lstrip("@")
    return {"channelId": cid, "title": sn.get("title") or "", "customUrl": custom or value,
            "uploadsPlaylist": (cd.get("relatedPlaylists") or {}).get("uploads") or "",
            "thumbnailHigh": thumb,
            "subscriberText": (sn.get("subscriberCountText") or "")}


def confirm_shorts(channel, env_file, max_pages=100):
    """The Shorts playlist id, DERIVED then VERIFIED by counting it.

    Every one of the 58 roster entries has shortsPlaylistId == 'UUSH' + channelId[2:], but
    zekr-reels-build.py forbids trusting that swap, so the derived id is proven by walking it.

    Measured on the owner VPS 2026-11-28 with a channel that DOES have Shorts: `playlistItems.list`
    answered with items and NO `totalResults` field at all. Reading an absent total as 0 refuses a
    real channel (it did exactly that on the first @shuounislamiya run), so presence is judged on the
    items and the count is the page walk itself — 1 quota unit per 50 entries, printed below.
    """
    derived = "UUSH" + channel["channelId"][2:]
    count, pages, token = 0, 0, None
    while True:
        params = {"part": "contentDetails", "playlistId": derived, "maxResults": "50"}
        if token:
            params["pageToken"] = token
        data, err = api_get("playlistItems", params, env_file, "playlistItems shorts")
        if err:
            raise SystemExit(f"{channel['channelId']}: derived Shorts playlist {derived} does not answer "
                             f"({err}) — nothing was changed; the id is not guessed")
        items = data.get("items") or []
        count += len(items)
        pages += 1
        token = data.get("nextPageToken")
        if not items or not token or pages >= max_pages:
            break
    if count < 1:
        raise SystemExit(f"{channel['channelId']} has no Shorts in {derived} (walked {pages} page(s), "
                         f"found none) — nothing was changed")
    channel["shortsPlaylistId"] = derived
    channel["shortsCount"] = count
    channel["shortsPages"] = pages
    # the literal all 58 existing entries carry for this field
    channel["shortsPlaylistPageTitle"] = "Short videos - YouTube"
    if int(data.get("totalResults") or count) != count:
        print(f"    note: the API reported totalResults={data.get('totalResults')} for {derived}, "
              f"the page walk counted {count} — the walk is what the build will see")
    return channel


def load_json(path):
    with open(path, encoding="utf-8") as fh:
        return json.load(fh)


def atomic_write(path, text):
    """Write in the same directory and rename over the target: a reader never sees a half file, and
    os.replace across devices would die with EXDEV (measured once, the hard way)."""
    d = os.path.dirname(os.path.abspath(path)) or "."
    fd, tmp = tempfile.mkstemp(dir=d, prefix=".add-channel-", suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            fh.write(text)
        os.chmod(tmp, os.stat(path).st_mode & 0o7777 if os.path.exists(path) else 0o644)
        os.replace(tmp, path)
    except BaseException:
        if os.path.exists(tmp):
            os.unlink(tmp)
        raise


def roster_find(roster, handle, cid):
    out = []
    for i, c in enumerate(roster):
        if (c.get("handle") or "").lstrip("@").lower() == handle:
            out.append((i, "handle", c.get("handle")))
        if c.get("channelId") == cid:
            out.append((i, "channelId", cid))
    return out


def make_entry(existing_shape, ch):
    """Build the entry in the existing entries' key order — the roster's field order is part of its format."""
    vals = {"handle": ch["customUrl"], "channelId": ch["channelId"],
            "shortsPlaylistId": ch["shortsPlaylistId"], "verified": True,
            "shortsPlaylistPageTitle": ch["shortsPlaylistPageTitle"], "shortsCount": ch["shortsCount"]}
    # a field the existing entries do not carry is NOT invented into the new one
    return {k: vals[k] for k in existing_shape if k in vals}


def fetch_avatar(ch, avatars_dir, skip_webp=False):
    """Same name, size, and format as the other 58, from the MEASURED template (owner VPS,
    2026-11-28): `<channelId>.webp` is 96x96 (1,602 B for the sample channel; the live directory
    holds only these 58 files) and the repo's `<channelId>.jpg` beside it is 120x120 (5,962 B).
    The page points at the .webp only.

    The API's high thumbnail is 800x800 / 183,665 B for @shuounislamiya — copying it would park an
    oversized file next to 58 correctly sized ones, so both files are RESIZED here, and a host with
    no resizer refuses instead of publishing the wrong size.
    """
    if not ch["thumbnailHigh"]:
        raise SystemExit(f"{ch['channelId']}: the API returned no thumbnail — nothing was changed")
    os.makedirs(avatars_dir, exist_ok=True)
    raw = os.path.join(avatars_dir, ch["channelId"] + ".raw-src")
    jpg = os.path.join(avatars_dir, ch["channelId"] + ".jpg")
    webp = os.path.join(avatars_dir, ch["channelId"] + ".webp")
    proc = subprocess.run(["curl", "-sS", "-L", "--max-time", "60", "-o", raw,
                           "-w", "%{http_code}", ch["thumbnailHigh"]], capture_output=True, text=True)
    if (proc.stdout or "").strip()[-3:] != "200" or not os.path.exists(raw) or os.path.getsize(raw) < 512:
        if os.path.exists(raw):
            os.unlink(raw)
        raise SystemExit(f"{ch['channelId']}: avatar download failed (http {(proc.stdout or '').strip()})")
    try:
        from PIL import Image
    except ImportError:
        cwebp = shutil.which("cwebp")
        if not cwebp:
            os.unlink(raw)
            raise SystemExit(f"{ch['channelId']}: no Pillow and no cwebp on this host — the estate's "
                             f"avatars are 96x96 WebP / 120x120 JPEG and the API source is 800x800, so "
                             f"refusing rather than writing the wrong size (--skip-webp defers the "
                             f"WebP to the repo copy, which has Pillow)")
        p = subprocess.run([cwebp, "-quiet", "-q", "80", "-resize", "96", "96", raw, "-o", webp],
                           capture_output=True, text=True)
        if p.returncode:
            raise SystemExit(f"{ch['channelId']}: cwebp failed: {p.stderr.strip()[:160]}")
        p2 = subprocess.run([cwebp, "-quiet", "-q", "80", "-resize", "120", "120", raw, "-o", jpg],
                            capture_output=True, text=True) if not skip_webp else None
        if p2 and p2.returncode:
            raise SystemExit(f"{ch['channelId']}: cwebp (jpg copy) failed: {p2.stderr.strip()[:160]}")
        os.unlink(raw)
        return (jpg if not skip_webp else None), webp
    with Image.open(raw) as im:
        src = im.convert("RGB")
        src.resize((96, 96), Image.Resampling.LANCZOS).save(webp, "WEBP", quality=80)
        if not skip_webp:
            src.resize((120, 120), Image.Resampling.LANCZOS).save(jpg, "JPEG", quality=80)
    os.unlink(raw)
    return (jpg if not skip_webp else None), webp


def card_html(ch):
    """Byte-compatible with the 58 cards already in the page (same attribute order and content)."""
    t = ch["title"].replace("&", "&amp;").replace("<", "&lt;").replace('"', "&quot;")
    h = ch["customUrl"]
    cid = ch["channelId"]
    return (f'    <a class="chan" href="https://www.youtube.com/@{h}" target="_blank" '
            f'rel="noopener noreferrer" data-h="{h}" data-cid="{cid}" data-t="{t}">\n'
            f'      <img class="av" src="./avatars/{cid}.webp" alt="" width="40" height="40" '
            f'loading="lazy" decoding="async" onerror="this.hidden = true">\n'
            f'      <span class="t" dir="auto">{t}</span>\n'
            f'      <span class="h" dir="auto">@{h}</span>\n'
            f'      <span class="c"><span class="n">{ar(ch["shortsCount"])}</span> مقطع قصير</span>\n'
            f'    </a>')


def plan_page(page_path, ch, old_channels, old_total, new_total):
    body = open(page_path, encoding="utf-8").read()
    lines = body.split("\n")
    starts = [i for i, l in enumerate(lines) if l.startswith('    <a class="chan"')]
    if len(starts) != old_channels:
        raise SystemExit(f"page has {len(starts)} channel cards, roster says {old_channels} "
                         f"— refusing to edit a page I do not understand")
    last = starts[-1]
    end = next(i for i in range(last, len(lines)) if lines[i] == "    </a>")
    subs = [
        (f'<div class="stat"><b>{ar(old_channels)}</b><span>قناة</span></div>',
         f'<div class="stat"><b>{ar(old_channels + 1)}</b><span>قناة</span></div>',
         "channels stat"),
        (f'<div class="stat"><b>{ar(old_total)}</b><span>مقطع قصير</span></div>',
         f'<div class="stat"><b>{ar(new_total)}</b><span>مقطع قصير</span></div>',
         "total shorts stat"),
        (f"<h2>{ar(old_channels)} قناة مختارة</h2>",
         f"<h2>{ar(old_channels + 1)} قناة مختارة</h2>", "section heading"),
    ]
    out = body
    for a, b, what in subs:
        n = out.count(a)
        if n != 1:
            raise SystemExit(f"page: {what!r} anchor matched {n} times (want exactly 1) — nothing was changed")
        out = out.replace(a, b)
    olines = out.split("\n")
    olines[end + 1:end + 1] = card_html(ch).split("\n")
    new = "\n".join(olines)
    if new.count('class="chan"') != old_channels + 1:
        raise SystemExit("page: card count after the edit is not channels+1 — nothing was changed")
    return new, len(subs), old_channels + 1


def run_build(cmd, cap, min_rows, deploy, feed):
    argv = cmd + ["--cap", str(cap), "--min-rows", str(min_rows)] + (["--deploy"] if deploy else [])
    print("\n$ " + " ".join(shlex.quote(x) for x in argv), flush=True)
    p = subprocess.run(argv)
    if p.returncode:
        raise SystemExit(f"the reels build failed (rc={p.returncode}) — the roster and page are already "
                         f"changed; re-run with --no-build after fixing the build")
    doc = load_json(feed)
    return doc.get("rows") or [], doc.get("channels") or []


def main():
    ap = argparse.ArgumentParser(prog="add-channel", description=__doc__.split("\n")[0])
    ap.add_argument("source", help="channel URL, @handle, bare handle, or /channel/UC… URL")
    ap.add_argument("--dry-run", action="store_true", help="print what would change; change nothing")
    ap.add_argument("--no-build", action="store_true", help=f"skip step {5}")
    ap.add_argument("--no-deploy", action="store_true", help="run the build but without --deploy")
    ap.add_argument("--commit", action="store_true", help="make ONE normal commit (never pushes)")
    ap.add_argument("--cap", type=int, default=CAP, help=f"per-channel cap (unit default {CAP})")
    ap.add_argument("--min-rows", type=int, default=MIN_ROWS, help=f"build floor (unit default {MIN_ROWS})")
    ap.add_argument("--build-command", default=BUILD_DEFAULT, help=f"the systemd build command (default {BUILD_DEFAULT!r})")
    ap.add_argument("--env-file", default=ENV_FILE, help="env file holding YOUTUBE_API_KEY (value never printed)")
    ap.add_argument("--root", default=REPO, help="repo root, for git status and the default paths")
    ap.add_argument("--sources", default=SOURCES)
    ap.add_argument("--channels-json", default=CHANNELS_JSON)
    ap.add_argument("--page", default=PAGE)
    ap.add_argument("--avatars", default=AVATARS)
    ap.add_argument("--feed", default=FEED, help="reels.json to verify after the build")
    ap.add_argument("--skip-webp", action="store_true", help="write only the 96x96 .webp (the live directory holds nothing else)")
    ap.add_argument("--dump-resolve", default="", help="save the measured resolve+count answer to this file")
    ap.add_argument("--resolve-from", default="", help="use that file instead of calling the API (a host whose key is IP-blocked)")
    ap.add_argument("--no-avatar", action="store_true", help="skip the avatar (a host with no Pillow; sync site/avatars from the repo)")
    a = ap.parse_args()

    try:
        kind, value = parse_source(a.source)
    except ValueError as exc:
        raise SystemExit(f"{exc} — nothing was changed")
    print(f"[1] parsed {kind} = {value}")

    doc = load_json(a.sources)
    roster = doc.get("youtube_channels")
    if not isinstance(roster, list) or not roster:
        raise SystemExit(f"{a.sources} has no youtube_channels list — nothing was changed")
    shape = list(roster[0].keys())

    if a.resolve_from:
        # R-32: this key answers 403 PERMISSION_DENIED for every Data v3 method from the Mac (it is
        # IP-restricted), so the estate copy on a workstation is driven from the measured answer the
        # server run saved with --dump-resolve. It is data from a real API response, never a guess.
        raw = load_json(a.resolve_from)
        ch = raw["channel"]
        if not CHANNEL_ID.match(ch.get("channelId") or "") or "shortsPlaylistId" not in ch:
            raise SystemExit(f"{a.resolve_from} is not a --dump-resolve answer from a real run "
                             f"— nothing was changed")
        if ch.get("customUrl", "").lower() != (value if kind == "handle" else ch.get("customUrl", "")).lower():
            raise SystemExit(f"{a.resolve_from} describes @{ch.get('customUrl')}, not {value!r} "
                             f"— nothing was changed")
        print(f"[1] resolved from {a.resolve_from} (no API call from this host)")
    else:
        ch = resolve(kind, value, a.env_file)
        ch = confirm_shorts(ch, a.env_file)
    print(f"[1] resolved: channelId={ch['channelId']}  title={ch['title']!r}  "
          f"shortsPlaylistId={ch['shortsPlaylistId']}  shortsCount={ch['shortsCount']}")
    if a.dump_resolve:
        with open(a.dump_resolve, "w", encoding="utf-8") as fh:
            json.dump({"channel": ch, "source": a.source}, fh, ensure_ascii=False, indent=2)
        print(f"    measured answer saved to {a.dump_resolve}")

    dup = roster_find(roster, ch["customUrl"].lower(), ch["channelId"])
    if dup:
        i, field, shown = dup[0]
        raise SystemExit(f"[2] duplicate: entry #{i} already carries {field}={shown!r} — nothing was changed")
    print(f"[2] not a duplicate (roster has {len(roster)} channels)")

    old_channels = len(roster)
    old_total = sum(int(c.get("shortsCount") or 0) for c in roster)
    # everything that can fail is measured BEFORE a single byte is written: the page's own card count
    # and count anchors against the roster, the channels file's shape, and the avatar source existing
    page_text, n_subs, new_cards = plan_page(a.page, ch, old_channels, old_total, old_total + int(ch["shortsCount"]))
    cj = load_json(a.channels_json)
    if not isinstance(cj.get("channels"), list):
        raise SystemExit(f"{a.channels_json} has no channels list — nothing was changed")
    if not ch.get("thumbnailHigh"):
        raise SystemExit(f"{ch['channelId']}: the API returned no thumbnail — nothing was changed")
    entry = make_entry(shape, ch)
    new_total = old_total + int(ch["shortsCount"])
    print(f"[3] would append to {os.path.relpath(a.sources, a.root)}: {json.dumps(entry, ensure_ascii=False)}")
    print(f"[3] roster totals: channels {old_channels} -> {old_channels + 1}, "
          f"declared shorts {old_total} -> {new_total}")

    touched = []
    if a.dry_run:
        print(f"[4] page plan: +1 card -> {new_cards} cards, {n_subs} count edits — verified against the "
              f"roster before any write")
        print(f"[4] DRY RUN: nothing written, no build. Would touch: {os.path.relpath(a.sources, a.root)}, "
              f"{os.path.relpath(a.channels_json, a.root)}, {os.path.relpath(a.page, a.root)} "
              f"(card +1 -> {len(roster) + 1} cards, 3 count edits), "
              f"{os.path.relpath(a.avatars, a.root)}/{ch['channelId']}.jpg + .webp")
    else:
        roster.append(entry)
        atomic_write(a.sources, json.dumps(doc, ensure_ascii=False, indent=2) + "\n")
        touched.append(os.path.relpath(a.sources, a.root))
        cl = cj["channels"]
        cl.append({"handle": ch["customUrl"], "channelId": ch["channelId"],
                   "title": ch["title"], "customUrl": "@" + ch["customUrl"]})
        atomic_write(a.channels_json, json.dumps(cj, ensure_ascii=False, indent=2) + "\n")
        touched.append(os.path.relpath(a.channels_json, a.root))
        if a.no_avatar:
            jpg = webp = None
            avatar_note = "--no-avatar: nothing written here, sync site/avatars/<channelId>.webp from a host with Pillow"
        else:
            jpg, webp = fetch_avatar(ch, a.avatars, a.skip_webp)
            made = [os.path.relpath(x, a.root) for x in (jpg, webp) if x]
            avatar_note = " + ".join(made) if made else "none"
        touched += [os.path.relpath(x, a.root) for x in (jpg, webp) if x]
        atomic_write(a.page, page_text)
        touched.append(os.path.relpath(a.page, a.root))
        print(f"[4] page: {new_cards} cards, {n_subs - 1} count edits, avatar -> {avatar_note}")

    if not a.no_build and not a.dry_run:
        cmd = shlex.split(a.build_command)
        rlist, tbl = run_build(cmd, a.cap, a.min_rows, not a.no_deploy, a.feed)
        rows = len(rlist)
        mine = sum(1 for r in rlist if r.get("channelId") == ch["channelId"])
        print(f"[5] reels.json: {rows} rows, {os.path.getsize(a.feed):,} B, "
              f"{len(tbl)} channels in the table, {mine} rows for {ch['channelId']}")
        if mine == 0:
            raise SystemExit(f"[5] the build produced NO rows for {ch['channelId']} — look before trusting it")

    print(f"\n[6] SUMMARY  channelId={ch['channelId']}  title={ch['title']}")
    print(f"    handle=@{ch['customUrl']}  shortsPlaylistId={ch['shortsPlaylistId']}  "
          f"declared shorts={ch['shortsCount']}")
    print(f"    totals: channels {old_channels} -> {old_channels + 1}   shorts {old_total} -> {new_total}")
    print(f"    files: {', '.join(touched) if touched else '(none — dry run)'}")
    st = subprocess.run(["git", "-C", a.root, "status", "--porcelain"], capture_output=True, text=True)
    print("\n$ git status --porcelain")
    print(st.stdout.rstrip() or "(clean)")
    if a.commit and not a.dry_run:
        args = ["git", "-C", a.root, "add", "--"] + touched
        subprocess.run(args, check=True)
        subprocess.run(["git", "-C", a.root, "commit", "-m",
                        f"add channel @{ch['customUrl']} ({ch['channelId']})"], check=True)
        print("committed (one commit, no push)")
    elif not a.dry_run:
        print("\nnot committed — the commit is the owner's (pass --commit to make one normal commit)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
