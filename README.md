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
  preflight, so the pipeline reaches the bundle. Nothing is styled with it yet —
  the starter page is unstyled scaffold, and the build currently warns
  "No utility classes were detected in your source files", which is true today.

That is the whole list. Run it today and the screen you get is still the Vite
starter demo (`src/App.tsx` is untouched scaffold code) — no Zekr screen exists yet.

Not built yet:
- the app screen itself — `src/App.tsx` is still the Vite starter page
- routing: `react-router-dom` is a pinned dependency, but no route exists in `src/` yet
- the reel feed itself (snap scrolling, one-play-at-a-time, offline message)
- video posters (`hq2.jpg` / `hqdefault.jpg` derivation) and the offline placeholder
- the settings screen and any categories/tags UI
- anything TikTok-specific (the schema reserves it; the player code is not written)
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
  `@tailwind` directives، والـ CSS اللي بيطلع من البناء فيه Tailwind preflight.
  مافيش حاجة متتنسّقة بيه لسه — صفحة Vite الافتراضية زي ما هي، والبناء
  بينبّه «No utility classes were detected in your source files» وده صحيح النهاردة.

ودول بس. لو شغّلته النهاردة هتشغل صفحة Vite الافتراضية (`src/App.tsx` لسه الكود
المبدأي) — مفيش أي شاشة بتاعة ذِكْر لسه.

### اللي لسه ما اتبنىش
- شاشة التطبيق نفسها — `src/App.tsx` لسه صفحة Vite الافتراضية
- توصيل الراوتر: `react-router-dom` مثبت في `package.json` بس مفيش أي `route` في `src/`
- الـ feed نفسه (الـ snap، تشغيل فيديو واحد في المرة، رسالة "من غير نت")
- الصور المصغّرة للفيديوهات (`hq2.jpg` و`hqdefault.jpg`) والمكان الفاضلي اللي بيظهر
  لما الصورة ما تتحملش
- شاشة الإعدادات وتصفية التصنيفات
- أي حاجة خاصة بالتيك توك (المخطط مستعدين لها، الكود لسه مش موجود)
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
