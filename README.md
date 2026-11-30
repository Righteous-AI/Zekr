# Zekr — ذِكْر

A vertical, full-screen feed of short videos on your phone: reels that snap
one-by-one, played through YouTube's official embed player. The clip list is
fetched from our own server; the app never browses or downloads video itself.

## What works today

Read this before you try it: this repository is a **working scaffold with a real
feed layer**, not the finished app.

Working today:
- the web scaffold: React 18 + Vite + TypeScript, builds with relative asset paths
  (`base: './'`)
- the Capacitor 8 Android shell: `cloud.redseafire.zekr`, generated `android/`
  project, sync verified
- Tailwind 3 wiring: `tailwind.config.js`, `postcss.config.js`, and `src/index.css`
  carrying the three `@tailwind` directives
- Hash routing: `src/routes.tsx` builds the tree with `createHashRouter` and
  `src/main.tsx` renders it through `RouterProvider`. There is exactly one route,
  `/`, and it renders `src/pages/FeedPage.tsx`.
- **the feed layer** — `src/lib/api.ts` (the seam) and `src/lib/cap/feedStore.ts`:
  a conditional GET for the feed on launch, a stored copy in IndexedDB, and a
  bundled ~30-clip sample as the last rung. `FeedPage` shows which rung it landed
  on: `live`, `saved copy`, or `bundled sample`.
- two gates: `npm run test` and `npm run check:network`
  (`tests/network-fence.test.ts` for the allow-list, `tests/feed-source.test.ts`
  for the fetch ladder and the channel-first chooser).

Not built yet:
- the reel card itself: the sanctioned embed player, snap scrolling,
  one-play-at-a-time, and the per-reel offline message
- the offline poster placeholder and the settings screen
- releases: there is no published APK and no Play Store listing

## Stack

React 18, Vite, TypeScript, Tailwind CSS, `createHashRouter`, Capacitor 8 (Android).

## Run and build

```bash
npm install
npm run dev            # web dev server
npm run build          # web bundle into dist/ (relative asset paths)
npm test               # network fence + feed ladder
npx cap sync android   # copy dist/ into the android project
npx cap open android   # or: cd android && ./gradlew assembleDebug
```

Node 22 (see `.nvmrc`).

## Where the clips come from

The app fetches one URL at runtime:

```
https://zekr.theredsea.top/reels.json
```

That file is rebuilt daily on the server by a separate pipeline. **The full list is
deliberately not in this repository, not in the bundle, and not in the APK** — it is
~3.6 MB and grows, and baking it in would freeze "the daily feed" at build time.

What ships instead is `src/data/reels.sample.json`: about 30 clips, used as the
first-run, no-network copy. `src/data/source.ts` is the only module in `src/` allowed
to import a reel list, and it exports that sample only.

### The startup ladder

```
launch
  -> conditional GET (If-None-Match: the stored ETag; weak tags accepted)
  -> 304            : render the cached copy
  -> 200            : render it, and replace the cache with it
  -> any error      : render the cached copy
                      -> and if there is none: the bundled sample
```

A body that will not parse counts as an error, so a corrupt feed can never overwrite
the last copy known to render. Cache and validator are one record, replaced together.
`If-None-Match` is not a CORS-safelisted header, so the browser preflights it — the
feed origin has to answer that preflight or the app will silently live off its cache.

### How the next clip is chosen

A channel is picked first, uniformly, and then one clip from that channel. A flat
shuffle over all 10,461 rows would let a 300-clip channel take almost every slot and
bury a 3-clip channel forever. A feed whose rows carry no usable `channelId` says so
on screen instead of quietly becoming a flat shuffle.

## Assumptions

The rules the app is built on, gathered in one place because several cards depend on their exact
wording: the settings state (B39) and its strings (B40), the settings screen (B41), the player that
reads them (B42), and the queue law the last two lines describe (B46's legs pin the behaviour; this
section is the paragraph all five lines live in).

- Theme defaults to the system setting: `light` and `dark` are the only two overrides a user gets.
- Language follows the device with Arabic as the fallback: the app asks the handset first and answers
  `ar` when the handset cannot say, or says a language this build has no catalog for.
- Settings persist locally only: what a user chooses is written to that device's own storage and is
  never uploaded, synced, or sent to the feed server.
- Each new batch avoids videos already shown in this session until all have been shown, then reshuffles everything.
- The same-channel no-back-to-back rule applies across batch boundaries, so a batch seam is not a chance to repeat a channel.

### Gestures and refresh

- The original request’s “swipe up” for refresh is the EXISTING pull-down-on-the-first-clip gesture: swipe up already means the next clip, so the gesture cards change nothing about it — the refresh answer to that assumption is the pull-down on the first tile.
- A swipe LEFT anywhere on the feed opens the settings screen; a swipe RIGHT on the settings screen
  goes back to the feed. Both answers come from the ONE exported decision in the feed page, so the two
  screens hold one opinion about a drag rather than two.
- A horizontal swipe NEVER pages a clip and NEVER starts a second playback. The vertical question -- is
  this a pull-down refresh? -- is always asked first, and a drag that is not clearly sideways belongs to
  the snap-scroll alone.
- There is no refresh button on the feed: the pull-down above is the only refresh, and the in-flight
  mark it paints carries no words of its own.
- The settings screen pads itself with the WebView safe-area insets (`env(safe-area-inset-*)`), so the
  list clears a display cutout instead of running under it.

## Reel list format

The live feed is `zekr-reels-v3`:

```json
{
  "schema": "zekr-reels-v3",
  "generatedAt": "2026-11-28T11:49:25Z",
  "capPerChannel": 300,
  "count": 10461,
  "channels": [
    { "channelId": "UCzPBBUB3SQlDx7EO00YawkQ", "channel": "tafsircenter", "handle": "tafsircenter", "count": 300 }
  ],
  "reels": [
    {
      "id": "OGPsn1iSSps",
      "platform": "youtube",
      "url": "https://www.youtube.com/watch?v=OGPsn1iSSps",
      "title": "تفسير الآيات من78 إلى82 في سورة الشعراء",
      "channel": "مركز تفسير للدراسات القرآنية",
      "channelId": "UCzPBBUB3SQlDx7EO00YawkQ",
      "tags": [],
      "categories": [],
      "publishedAt": "2026-11-25T23:00:12Z",
      "durationSec": 62
    }
  ]
}
```

- `id` — the 11-character YouTube video id. An id that is not one is dropped at the
  door: it is what the embed src and the poster path are built from.
- `platform` — `youtube`, and nothing else. Any other value is dropped, not skipped.
- `channelId` — the join key to `channels`. No `channelId` means the clip is shown but
  the balanced chooser is off, and the screen says so.
- `publishedAt` / `durationSec` — carry the channel-first decision, nothing else.

The bundled sample is the older flat `zekr-reels-v1` shape (same row fields minus
`channelId`, `publishedAt`, `durationSec`). `normalise()` in `src/types/reel.ts` gives
both shapes one internal form and throws away any row a player cannot be built from.

### Posters

`posterUrl()` in the seam builds `https://i.ytimg.com/vi/<id>/hqdefault.jpg` for a
validated id, and returns nothing for one that is not a video id. `i.ytimg.com` appears
in no other file in `src/`.

### Filling titles and channels

`scripts/fill-meta.mjs` fills `title` and `channel` into a reel file using YouTube's
public oEmbed endpoint. It is a curator's tool, run by hand on a workstation:

```bash
node scripts/fill-meta.mjs path/to/reels.json
```

It needs no API key. The shipped app never runs it and makes no request of its own
beyond the three allow-listed origin kinds.

## Network law (allow-list)

The app may contact exactly three kinds of origin:

1. `https://zekr.theredsea.top/reels.json` — the feed, GET only, conditional
2. the YouTube embed domains — the official IFrame player only
3. `i.ytimg.com` — the poster for a clip

Nothing else, for any reason. No analytics, no scraping, no downloading, no saved
video files, no accounts. `tests/network-fence.test.ts` enforces this: it denies by
default, honours hosts only on a dot boundary (`www.youtube.com` passes,
`youtube.com.attacker.net` and `notyoutube.com` fail), exempts attribution prose by
**key name** (`note`, `attribution`, `notice`, `license`, `source`, `description`,
`comment`) so the dataset's ODC-By notice stays exactly as written, and fails closed
when `src/` is missing or data will not parse. The seam (`src/lib/api.ts`) is the only
file allowed to call `fetch(` or name the feed origin; `src/lib/embeds/` is the only
directory allowed to hold a player URL.

## Privacy

- no accounts, no sign-in, no analytics, no ads, no trackers
- the app stores one thing: the last-good feed copy (IndexedDB), so it opens offline
- the clip itself plays inside YouTube's official embed player, so **the video needs
  an internet connection** and YouTube loads its own assets — that traffic goes
  between your device and YouTube, not to us
- with no network and no cached copy, the app shows the bundled sample instead of an
  error page

## Data and attribution

`src/data/reels.sample.json` is a small subset derived from the HackerTube dataset —
see `NOTICE` for the attribution and licence (ODC-By 1.0). The full dataset is not
part of this repository and is not redistributed here. Video titles and channel
names belong to their respective creators.

## Licence

MIT — see `LICENSE`.

---

## ذِكْر (بالعربية)

تطبيق أندرويد فيه feed عمودي بياخد الشاشة كلها، فيديو فيديو بحركة snap، وكل فيديو
بيتشغّل من مشغّل يوتيوب الرسمي. قائمة المقاطع بتتجلب من سيرفرنا؛ التطبيق مبيتصفّحش
واديميّش أي فيديو بنفسه.

### اللي شغال دلوقتي
- هيكل الويب: React 18 وVite وTypeScript، والبناء بيطلع بمسارات نسبية
- هيكل أندرويد بـ Capacitor 8 باسم `cloud.redseafire.zekr`
- توصيل Tailwind 3 وتوجيه بالـ hash: `src/routes.tsx` بيبنّي الشجرة بـ
  `createHashRouter` و`src/main.tsx` بيعرضها بـ `RouterProvider`
- **طبقة التغذية**: `src/lib/api.ts` (الـseam) و`src/lib/cap/feedStore.ts` — طلب
  مشروط للتغذية وقت الفتحة، ونسخة محفوظة في IndexedDB، وعيّنة مضمّنة ~٣٠ مقطع كآخر
  درجة. `FeedPage` بتقول درجة إيه اللي عرضتها: `live` أو `saved copy` أو
  `bundled sample`
- بوابتين: `npm run test` و`npm run check:network`

### اللي لسه ما اتبنىش
- كارت المقطع نفسه: المشغّل الرسمي، الـ snap، تشغيل فيديو واحد في المرة، ورسالة
  "من غير نت" على المقطع
- الصورة المصغّرة البديلة وشاشة الإعدادات
- مفيش APK منشور ومفيش صفحة على Google Play

### فين القائمة الأصلية
التطبيق بيطلب رابط واحد وقت التشغيل:

```
https://zekr.theredsea.top/reels.json
```

القايمة الكاملة **متعمّد مش في المستودع ولا في الـbundle ولا في الـAPK** — حجمها
~٣.٦ ميجا وبتكبر كل يوم، ووضعها في التطبيق معناه إن "تغذية اليوم" هتتجمّد عند يوم
البناء. اللي بيتSHIP مع التطبيق هو `src/data/reels.sample.json` (حوالي ٣٠ مقطع)
كنسخة أول فتحة من غير نت. `src/data/source.ts` هو الملف الوحيد اللي سمحته يستورد
قايمة، وبيصدّر العيّنة دي بس.

### سلّم الفتحة

```
الفتحة
  -> طلب مشروط (If-None-Match بالـ ETag المحفوظ؛ الوسوم الضعيفة مقبولة)
  -> 304      : النسخة المحفوظة
  -> 200      : اعرضها، واستبدل الكاش بيها
  -> أي خطأ   : النسخة المحفوظة
                -> ولو مفيش: العيّنة المضمّنة
```

body مقريش = خطأ، عشان قايمة بايظة ما تستبدلش آخر نسخة عرفة تتعرض. الكاش والوسوم
سجل واحد يستبدلوا مع بعض. `If-None-Match` مش من رؤوس CORS الآمنة، فالمتصفح بيبعت
preflight — ولازم أصل التغذية يردّ عليه، للتطبيق هيفضل عايش على الكاش في صمت.

### اختيار المقطع الجاي
القناة بتتختار الأول بالتساوي، وبعدين مقطع منها. الخلط المسطّح على ١٠٬٤٦١ صف بيدي
قناة الـ٣٠٠ مقطع كل مكان تقريبًا وبيدفن قناة الـ٣ مقاطع للأبد. وأي تغذية صفوفها ملهاش
`channelId` صالح بتقول كده على الشاشة بدل ما تبقى خلط مسطّح في صمت.

### قانون الشبكة
التطبيق مسموح له يلامس ثلاثة أنواع أصول بس:

1. `https://zekr.theredsea.top/reels.json` — التغذية، GET بس، بشروط
2. نطاقات embed يوتيوب — مشغّل الـIFrame الرسمي بس
3. `i.ytimg.com` — صورة المقطع

ولا أي حاجة تانية لأي سبب. `tests/network-fence.test.ts` هو الحارس: مقفول افتراضيًا،
وبيقبل النطاقات بحدّ النقطة بس، ومعفي كلام النسبة باسم الحقل (مش بالمسار) عشان تنويه
رخصة ODC-By يفضل زي ما هو.

### الخصوصية
- مفيش حسابات، مفيش تسجيل دخول، مفيش analytics أو إعلانات أو تتبّع
- التطبيق بيحفظ حاجة واحدة: آخر نسخة صحيحة من التغذية (IndexedDB) عشان يفتح من غير نت
- المقطع بيمشي جوّه مشغّل يوتيوب الرسمي، فالفيديو نفسه هيحتاج إنترنت، والمرور ده بين
  جهازك ويوتيوب مش بينا
- من غير نت ومن غير نسخة محفوظة التطبيق بيعرّض العيّنة المضمّنة بدل صفحة خطأ

### ملف العيّنة
عيّنة `src/data/reels.sample.json` مشتقة من بيانات HackerTube (رخصة ODC-By 1.0) —
التفاصيل في `NOTICE`. البيانات الكاملة مش جزء من المستودع. عناوين الفيديوهات وأسماء
القنوات حقوق أصحابها.
