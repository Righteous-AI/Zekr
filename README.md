# Zekr — ذِكْر

A vertical, full-screen feed of hand-picked short videos on your phone: reels that
snap one-by-one, YouTube and TikTok first, played through the platforms' official
embed players.

## What works today

Read this before you try it: this repository is the **scaffold**, not the finished
app.

Working today:
- the web scaffold: React 18 + Vite + TypeScript, builds with relative asset paths
  (`base: './'`)
- the Capacitor 8 Android shell: `cloud.redseafire.zekr`, generated `android/`
  project, sync verified
- Tailwind 3 wiring: `tailwind.config.js`, `postcss.config.js`, and `src/index.css`
  carrying the three `@tailwind` directives. The built CSS contains Tailwind's
  preflight and the utility classes the placeholder page actually uses.
- Hash routing: `src/routes.tsx` builds the tree with `createHashRouter` and
  `src/main.tsx` renders it through `RouterProvider`. There is exactly one route,
  `/`, and it renders `src/pages/FeedPage.tsx`: a full-screen placeholder that
  shows the app name and nothing else. The Vite starter page (`src/App.tsx`,
  `src/App.css`) has been deleted.
- A deny-by-default **network fence**, run by two npm scripts (`npm run test` and
  `npm run check:network`, both executing `tests/network-fence.test.ts`):

  - the code leg scans `src/` source files (`.ts`/`.tsx`/`.js`/`.jsx`) for network
    primitives — `fetch(`, `XMLHttpRequest`, `WebSocket`, `navigator.sendBeacon`,
    `new EventSource` — and for `https://` origins, honouring the
    `youtube.com` / `youtube-nocookie.com` / `tiktok.com` allow-list only inside
    `src/lib/embeds/`;
  - the data leg parses `src/data/**/*.json` and host-checks every endpoint: a value
    under a `url` key (or a key ending `Url`) must parse, must be `https:`, and must
    match an allow-list host on a **dot boundary** — `www.youtube.com` passes while
    `youtube.com.attacker.net` and `notyoutube.com` fail — and an off-list endpoint
    nested inside a legitimate URL fails too;
  - attribution prose is exempt **by key name** (`note`, `attribution`, `notice`,
    `license`, `source`, `description`, `comment`), never by path, so the dataset's
    ODC-By notice stays exactly as it was written;
  - a missing or unreadable `src/`, and data that will not parse, fail the gate
    rather than pass blind.

  This adds no network behaviour of its own: it is a guard that turns red if direct
  media access ever appears. A host that starts with a dot (`https://.youtube.com/x`)
  is rejected, and so is a nested `http://` endpoint smuggled inside an allow-listed
  `https://` value. Two forms are knowingly NOT covered yet, and the test asserts that
  fact out loud so the day they get covered cannot pass silently: a nested
  protocol-relative endpoint (`…&u=//evil.example/x`), and a nested origin inside a file
  under `src/lib/embeds/`. Both wait for the scheme-agnostic extractor that arrives when
  sanctioned hosts first appear in code.

That is the whole list. Run it today and you get a black screen with the word
"Zekr" on it: the shell, the router and the styling pipeline are real, the feed
is not.

Not built yet:
- the reel feed itself (snap scrolling, one-play-at-a-time, offline message)
- video posters (`hq2.jpg` / `hqdefault.jpg` derivation) and the offline placeholder
- the settings screen and any categories/tags UI
- anything TikTok-specific (the schema reserves it; the player code is not written)
- leftover scaffold images in `src/assets/` (`hero.png`, `react.svg`, `vite.svg`) —
  unreferenced since the starter page was deleted; no step is allowed to remove them yet
- releases: there is no published APK and no Play Store listing

## Stack

React 18, Vite, TypeScript, Tailwind CSS, `createHashRouter`, Capacitor 8 (Android).

## Run and build

```bash
npm install
npm run dev            # web dev server
npm run build          # web bundle into dist/ (relative asset paths)
npx cap sync android   # copy dist/ into the android project
npx cap open android   # or: cd android && ./gradlew assembleDebug
```

Node 22 (see `.nvmrc`).

## Privacy

- no accounts, no sign-in, no analytics, no ads, no trackers
- the app stores nothing about you and contacts no server of ours
- videos will play inside the official YouTube/TikTok embed players, so **the video
  itself will need an internet connection** and the platform loads its own assets —
  that traffic goes between your device and the platform, not to us
- the reel list will be a local file inside the app, so browsing the list will work
  offline, and a reel whose embed cannot load will show a clear message instead of a
  blank screen (the feed that does this is not built yet)

## Reel list format

`src/data/reels.json` will be the feed the app shows. `src/data/reels.sample.json` is
a 30-video **sample** for developing and testing the feed, the snapping, and the
offline message — it is not a selection of recommended videos.

Both files have the same flat shape:

```json
{
  "schema": "zekr-reels-v1",
  "reels": [
    {
      "id": "spUNpyF58BY",
      "platform": "youtube",
      "url": "https://www.youtube.com/watch?v=spUNpyF58BY",
      "title": "But what is the Fourier Transform? A visual introduction.",
      "channel": "3Blue1Brown",
      "tags": ["fourier analysis", "signal processing"],
      "categories": ["Mathematics"]
    }
  ]
}
```

- `id` — for `platform: "youtube"` the 11-character video id; for
  `platform: "tiktok"` the numeric post id used by the `tiktok.com/player/v1/{id}`
  embed.
- `platform` — `"youtube"` or `"tiktok"`.
- `title` / `channel` — filled in at curation time, see below.
- `tags` / `categories` — plain strings, for filtering later.

Switch between the sample and the real list with one flag: set `SAMPLE = true` in
`src/data/source.ts`. The two files have identical shapes.

Whether any given video can be embedded is only known at play time — the feed must
handle a reel that will not play: show a clear message and move on.

### Posters without an API key (planned, not implemented yet)

The feed will derive a poster from the video id:
`https://i.ytimg.com/vi/<id>/hq2.jpg` (a frame from the middle of the video), with
`hqdefault.jpg` as fallback, and a neutral placeholder when offline. No code does
this today — the feed itself is still unbuilt.

### Filling titles and channels

`scripts/fill-meta.mjs` fills `title` and `channel` into a reel file using YouTube's
public oEmbed endpoint. Run it by hand while curating:

```bash
node scripts/fill-meta.mjs src/data/reels.json
```

It needs no API key. The shipped app never runs it and makes no extra network
requests of its own.

## Data and attribution

`src/data/reels.sample.json` is a small subset derived from the HackerTube dataset —
see `NOTICE` for the attribution and licence (ODC-By 1.0). The full dataset is not
part of this repository and is not redistributed here. Video titles and channel
names belong to their respective creators.

## Licence

MIT — see `LICENSE`.

---

## ذِكْر (بالعربية)

تطبيق أندرويد فيه feed عمودي بياخد الشاشة كلها، فيديو فيديو بحركة snap، ونبدأ
بيوتيوب والتيك توك، وكل فيديو بيتشغّل من مشغّل المنصة الرسمي نفسه.

### اللي شغال دلوقتي
- هيكل الويب: React 18 وVite وTypeScript، والبناء بيطلع بمسارات نسبية
- هيكل أندرويد بـ Capacitor 8 باسم `cloud.redseafire.zekr`
- توصيل Tailwind 3: ملفين إعداد و`src/index.css` اللي فيه الثلاثة
  `@tailwind` directives، والـ CSS اللي بيطلع من البناء فيه Tailwind preflight
  وفيه كمان الـ utility classes اللي الصفحة بتستخدمها فعليًا.
- توجيه بالـ hash: `src/routes.tsx` بيبنّي الشجرة بـ `createHashRouter` و`src/main.tsx`
  بيعرضها بـ `RouterProvider`. فيه مسار واحد بس هو `/`، وبيعرض `src/pages/FeedPage.tsx`:
  صفحة فاضلة على قد الشاشة بتوري كلمة اسم التطبيق وبس. صفحة Vite الافتراضية
  (`src/App.tsx` و`src/App.css`) اتحذفت.
- سياج شبكة مقفول افتراضيًا، بيشتغل بأمرين: `npm run test` و`npm run check:network`،
  والاتنين بينفّذوا `tests/network-fence.test.ts`:

  - رجل الكود: بيمسح ملفات الكود في `src/` (`ts` و`tsx` و`js` و`jsx`) بحثًا عن أدوات
    الشبكة (`fetch(` و`XMLHttpRequest` و`WebSocket` و`navigator.sendBeacon` و`new EventSource`)
    وعن عناوين `https://`؛ المواقع الثلاثة المرخّصة (`youtube.com` و`youtube-nocookie.com`
    و`tiktok.com`) متقبلة بس جوه `src/lib/embeds/`.
  - رجل البيانات: بيقرا `src/data/**/*.json` وبيقيس الـ hostname لكل عنوان. أي قيمة تحت
    مفتاح `url` أو مفتاح منتهي بـ `Url` لازم تتقري، وتكون `https:`، والـ hostname بتاعها
    يطابق موقع مرخّص **بحدّ النقطة**: `www.youtube.com` يعدّي، و`youtube.com.attacker.net`
    و`notyoutube.com` يفشلوا. وأي عنوان مخالف مخبّي جوه عنوان صحيح كمان مرفوض.
  - كلام النسبة معفي **باسم الحقل** (`note` و`attribution` و`notice` و`license` و`source` و
    `description` و`comment`) ومش بالمسار — عشان كده تنويه رخصة ODC-By جوه ملف البيانات
    فاضل زي ما كُتب.
  - لو `src/` مش موجود أو ملف بيانات مابقريش، البوابة بتفشل بدل ما تعدّي وهي عمياء.

  ده ما بيضيفش أي سلوك شبكة؛ هو حارس يحمّر لو أي وصول ميديا مباشر ظهر. أي host بيبدأ
  بنقطة زي `https://.youtube.com/x` مرفوض، وأي عنوان `http://` مخبّي جوه قيمة `https://`
  مرخّصة مرفوض كمان. فيه شكلين معروف إنهم برّا التغطية لسه، والاختبار بيقول كده صراحة
  عشان يوم ما يتغطّوا ما يعدّيش في صمت: عنوان protocol-relative مخبّي جوه قيمة زي
  `…&u=//evil.example/x`، وعنوان فيّب جوه ملف تحت `src/lib/embeds/`. الاتنين مستنيين
  الـ extractor اللي بيمسح كل البروتوكولات، واللي هييجي مع إدخال المواقع المرخّصة في الكود.

ودول بس. لو شغّلته النهاردة هتشوف شاشة سودا فيها كلمة "Zekr": الهيكل والراوتر
وماكين التنسيق موجودين فعليًا، الـ feed لسه مش موجود.

### اللي لسه ما اتبنىش
- الـ feed نفسه (الـ snap، تشغيل فيديو واحد في المرة، رسالة "من غير نت")
- الصور المصغّرة للفيديوهات (`hq2.jpg` و`hqdefault.jpg`) والمكان الفاضلي اللي بيظهر
  لما الصورة ما تتحملش
- شاشة الإعدادات وتصفية التصنيفات
- أي حاجة خاصة بالتيك توك (المخطط مستعدين لها، الكود لسه مش موجود)
- صور فضلة من الهيكل في `src/assets/` (`hero.png` و`react.svg` و`vite.svg`) —
  مفيش أي حاجة بتستخدمها بعد ما صفحة Vite الافتراضية اتحذفت، ومفيش خطوة مسموح لها
  تمسحها لسه
- مفيش APK منشور ومفيش صفحة على Google Play

### الخصوصية
- مفيش حسابات، مفيش تسجيل دخول، مفيش أي analytics أو إعلانات أو تتبّع
- التطبيق مبيحفظش أي حاجة عنك، ومبيتصلش بأي سيرفر بتاعنا
- الفيديو هيمشى جوّه مشغّل المنصة الرسمي، فلذلك **الفيديو نفسه هيحتاج إنترنت**،
  والمرور ده هيكون بين جهازك والمنصة مش بينا
- قائمة الفيديوهات هتبقى ملف جوّه التطبيق، فتصفح القائمة هيشتغل من غير نت، وأي فيديو
  مشغّله ما حملش هيطلع بدل الشاشة الفاضية رسالة واضحة (الـ feed ده لسه ما اتبنىش)

### ملف الفيديوهات
`src/data/reels.json` هي القائمة اللي التطبيق هيعرضها،
و`src/data/reels.sample.json` دي عيّنة ٣٠ فيديو للاختبار بس (الـ feed والـ snap
ورسالة عدم النت) ومش اختيار توصيات. نفس الشكل بالظبط، والتبديل بينهم إنك
تحط `SAMPLE = true` في ملف `src/data/source.ts`.

### الرخص
ملف العيّنة مشتق من بيانات HackerTube (رخصة ODC-By 1.0) — التفاصيل في `NOTICE`.
البيانات الكاملة مش جزء من المستودع دي. عناوين الفيديوهات وأسماء القنوات حقوق
أصحابها.
