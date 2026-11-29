# Arabic

What Arabic software says, and how. Read it before you write an Arabic string.

## Register

- **Modern Standard Arabic** (فصحى), the Arabic of Apple, Google, Microsoft and
  Netflix interfaces. No dialect, no classical flourish, no rhymed prose.
- **The reader is addressed through the verb, masculine singular**: اختر،
  أدخل، اضغط، تحقّق، أعد المحاولة. Never the pronoun أنت or أنتِ, never a slash
  or brackets for gender (اختر/ي، مستخدم(ة)). A suffix that addresses the reader
  is fine (حسابك، مكتبتك، لأنك شاهدت) because it reads the same for everyone.
- Where an impersonal turn reads as naturally, prefer it: يمكن تغيير ذلك لاحقًا
  من الإعدادات.
- يُرجى at most once on a screen, and only where a favour is asked. Never من
  فضلك.
- The product does not say نحن about itself. Say KROMA or الخادم. KROMA is
  masculine (لا يعرف KROMA، تعذّر على KROMA قراءة …); a module (وحدة) is
  feminine and takes a feminine verb (تقرأ، تعدّل، تصل إلى، تشغّل).
- Short. Arabic runs longer than English: take the shorter natural phrase, do
  not cut words out of a long one. A television button has the room of one or
  two words.
- Viewer screens (home, title page, player, search): short, warm, plain. Admin
  and setup: precise and calm; a technical term stays technical and gets one
  plain sentence where the English explains it. The website: clear claims, no
  hype words (ثوري، مذهل), no piled exclamation marks.

## The form of each kind of string

| Kind | Form | Example |
|---|---|---|
| Button, tab, menu item, toggle, column heading | the verbal noun (masdar), never an imperative | حفظ، إلغاء، تشغيل، إضافة ملف شخصي، تسجيل الدخول، إعادة المحاولة |
| Button that speaks for the reader | the plain masdar; an Arabic button does not say *my* | إنشاء حساب (for *Create my account*) |
| Screen title | a noun phrase, a masdar phrase, or a question | الإعدادات، إضافة خادم، ما المشكلة؟ |
| Confirmation title | the masdar + ؟, the same form as the button | حذف الملف الشخصي؟، الخروج من KROMA؟ (no هل تريد) |
| Instruction in a sentence | the imperative | أدخل الرمز الظاهر على التلفزيون. |
| Placeholder of a field | the imperative, or what goes in it | اختر تاريخًا، فيلم، مسلسل… |
| Work in progress | جارٍ + masdar + … | جارٍ التحميل…، جارٍ الحفظ…، جارٍ الفحص… |
| Result | تم or تمت + masdar, or a passive participle as a status | تم الحفظ، تمت الإضافة إلى قائمتي.، محفوظ، متصل |
| Error with a subject | تعذّر + masdar, then what to do | تعذّر الاتصال بالخادم. تحقّق من العنوان ثم أعد المحاولة. |
| Not found | تعذّر العثور على … | تعذّر العثور على المكتبة |
| Short failure status (a badge) | فشل, one word | فشل |
| Empty state | what is true, then the way out | لا توجد أفلام في المكتبة بعد. |
| Hint | a full sentence with its full stop | ينتمي كل ملف إلى مكتبة واحدة. |
| Label, setting | a noun phrase in the definite form | لغة الصوت، تمويه الخلفية |
| Option in a list | the bare form, agreeing with the setting's noun | تلقائية (الجودة)، عادية (السرعة)، إيقاف |
| A job's description | a present verb, masculine, the job as subject | يعيد فحص المجلدات، ويزامن قاعدة البيانات… |

تعذّر agrees with the masdar that follows it: تعذّر تحميل، تعذّر إرسال, but
تعذّرت إضافة، تعذّرت إعادة تعيين، تعذّرت الكتابة. Once a word stands between
them (تعذّر على KROMA قراءة …) the masculine is right.

Never فشل في … as a sentence opener. A sentence that would start with it says
what happened instead: حدث خطأ في البث على الخادم.

## Typography

- Arabic punctuation: comma `،`, semicolon `؛`, question mark `؟`. Full stop
  `.`, colon `:` and exclamation `!` as in English. No space before any of them.
- A list in `vocab.*` keeps the Latin comma `,`: the server splits on it.
- Quotation marks `«…»` for a quoted label, a title or an option value:
  «متابعة المشاهدة»، «{title}»، «تلقائي».
- The ellipsis is one character, `…`.
- **Digits are Western, always** (0123456789), never ٠١٢٣. Metadata is already
  written that way (1080p, 5.1, 2024). Percent `50%` with no space. Decimal
  point `.`, thousands `,`: `format.numberSample` is exactly `12,345.6`.
- Units in a sentence are words: ساعة، دقيقة، ثانية. In a compact format they
  are the abbreviations with a space after the number: `2 س 30 د`, `45 د`,
  `10 ث`, `3 ي 4 س` (يوم). Bytes: `بايت`, `ك.ب`, `م.ب`, `غ.ب`, `ت.ب`, `ب.ب`, with
  a space: `1.5 غ.ب` (Apple's Arabic).
- A relative time: `منذ 5 د`، `منذ 2 س`، `منذ 3 ي`, and الآن for *just now*.
- No tatweel (ـ), ever. It hides in بـ and لـ before a Latin word or a
  placeholder: write متصل بجهاز {device}، للمستخدم {name}، تصل إلى {to}, or
  turn the sentence.
- No vowel marks, with three exceptions: a shadda where it avoids a misreading
  (تعذّر، تحقّق، تعدّه، شغّل), the tanwin of جارٍ and ليالٍ, and the tanwin fath of
  an adverb or an accusative, written on the letter before the alif (حاليًا،
  مؤقتًا، تلقائيًا، فيلمًا). The fixed words of the table below keep the marks
  the table gives them (مُفعَّل، مُعطَّل، مُشاهَد، أُضيف، بُعد). A passive verb is
  turned rather than voweled: تم نقله أو حذفه, not نُقل أو حُذف.
- Correct hamza (أ إ آ ؤ ئ ء), taa marbuta (ة) and alif maqsura (ى). A native
  eye sees a wrong hamza as a spelling mistake. CLDR's own Arabic data has some
  (الكرى for Cree): check what you copy.
- No capitals and no italics exist. Never imitate them with quotes. An English
  heading in capitals (EPISODES, RECENT SEARCHES) is the plain noun: الحلقات،
  عمليات البحث الأخيرة.
- Brand and product names stay in Latin script: KROMA, TMDB, Plex, Jellyfin,
  Emby, Kodi, Trakt, Samsung, Tizen, LG, webOS, Apple TV, Android TV, Roku,
  Chromecast, Docker, Synology, GitHub, Cloudflare, WireGuard, YouTube, Safari,
  App Store, Google Play, Whisper, MiniLM.
- So do codec, format and protocol names: HEVC, H.264, H.265, AV1, VP9, AAC,
  DTS, Atmos, HDR, Dolby Vision, 4K, HLS, WebVTT, PGS, VobSub, DLNA, mDNS, VPN,
  SSO, OIDC, SMTP, URL, API, IP, PIN, QR, HTTP, HTTPS, CPU, GPU, RSS, SQLite,
  ffmpeg, ffprobe, cron, EBU R128, `.nfo`.
- A Latin name takes the Arabic noun in front of it when the sentence needs
  one: رمز PIN، رمز QR، مفتاح API، عنوان URL، خدمة TMDB، جهاز Roku، مشغّل VLC.
- **Do not start a message with a Latin word or a `{placeholder}`** when the
  sentence can start with Arabic: the first strong character decides the line's
  direction on some screens. *{title} was added* is تمت إضافة «{title}»;
  *TMDB is not available* is خدمة TMDB غير متاحة. A label that is only a value
  (`{gb} غ.ب`, `{current} من {total}`) keeps the placeholder first.
- Never insert invisible characters (RLM, LRM, ZWJ, ZWNJ, bidi isolates).
  Direction is handled in code. `‹` and `›` mirror by themselves in a
  right-to-left line: keep the source's character.
- Keep every `{placeholder}` exactly as the source spells it, and keep markup
  exactly: `**bold**`, backticks, `<tags>`, URLs, `$t(...)`, `[KROMA]`, and a
  leading or trailing space the code joins on (`" (مكتوم)"`, `"… ضمن "`).
- A word, not a symbol: و، أو. Not `+`, not `/`, not `&` (حركة ومغامرة).
- An episode code is م and ح with Western digits: `م1 · ح3`, a season alone
  `م1`, a button تشغيل م1 · ح3. A code the server writes into a sentence
  (`S01E04`) stays as it comes: الحلقة {episode} من «{title}» متاحة الآن.
- An age band: من سن 7، من سن 13، لجميع الأعمار. Not `+7`, which a
  right-to-left line can reverse.

## Fixed vocabulary

| English | Arabic | Never |
|---|---|---|
| Home | الرئيسية | البيت |
| Search (button / screen) | بحث / البحث | |
| Settings | الإعدادات | الضبط |
| Library | المكتبة | |
| Movie / Movies | فيلم / الأفلام | |
| Series, show | مسلسل / المسلسلات | برنامج تلفزيوني |
| Season | الموسم (مواسم) | |
| Episode | الحلقة (حلقات) | |
| Title (a movie or series) | عمل (أعمال): أعمال مشابهة، لم يعد هذا العمل في المكتبة | عنوان, unless it means the name text |
| Name text of a title | العنوان; original title: العنوان الأصلي; sort title: عنوان الفرز | |
| Collection | المجموعة | |
| Genre | النوع (الأنواع) | الجنس |
| Kind (of title, of notification) | نوع العمل، نوع (أنواع) | |
| Play | تشغيل | |
| Resume (playback) | استئناف; Resume at {time}: الاستئناف من {time} | |
| Restart (from the start) | من البداية | |
| Continue watching | متابعة المشاهدة | |
| Pause / Paused | إيقاف مؤقت / متوقف مؤقتًا | |
| Stop | إيقاف | |
| Next episode / Up next | الحلقة التالية / التالي | |
| Skip intro / Skip credits / Skip recap | تخطي المقدمة / تخطي شارة النهاية / تخطي الملخص | |
| Intro / Credits (a chapter, a marker) | المقدمة / شارة النهاية | الجينريك |
| Theme music (of a series) | موسيقى الشارة | |
| Markers (episode intro and credits) | المقدمة والنهاية; the job: اكتشاف المقدمة وشارة النهاية | |
| Watched / Mark as watched / Unwatched, To watch | تمت المشاهدة / تحديد كمُشاهَد / غير مُشاهَد | |
| Marked as watched | تم التحديد كمُشاهَد. | |
| In progress (watching) | قيد المشاهدة | |
| My list, watchlist | قائمتي; Add to my list: إضافة إلى قائمتي | |
| Trending | الأكثر رواجًا; a chip: رائج | الترند |
| Recently added | أُضيف مؤخرًا | |
| For you | لك; the row in prose: «لك» | من أجلك |
| Featured | مختارات | |
| Critically acclaimed / Acclaimed (a chip) | أشاد بها النقاد / أشاد به النقاد | |
| Don't miss (a row) | لا يفوتك | |
| Similar titles | أعمال مشابهة | |
| Starring {name}, With {name} (a row) | بطولة {name} | مع {name} |
| From {director} (a row) / Directed by | من إخراج {name} / إخراج | |
| Because you watched {title} | لأنك شاهدت «{title}» | |
| Subtitles / a subtitle track | الترجمة / ترجمة | العناوين الفرعية |
| SDH, captions for the deaf | ترجمة للصم وضعاف السمع | |
| Forced (subtitles) | مفروضة | إجبارية |
| Subtitles off, Off (an option in a player list) | إيقاف | |
| Audio / audio track | الصوت / مسار صوتي، المسار الصوتي | |
| Audio language | لغة الصوت | |
| Dubbed | مدبلج | |
| Original version | النسخة الأصلية | |
| Quality / Resolution / Bitrate | الجودة / الدقة / معدل البت | |
| Codec | الترميز (الترميزات) | كوديك |
| Encoder | المرمّز (مرمّز الفيديو) | |
| Transcode, transcoding | تحويل الترميز | |
| Direct play | التشغيل المباشر; Direct play in AV1: تشغيل مباشر بترميز AV1. | |
| Remux, repackaged (the server) | إعادة التغليف على الخادم; تتم إعادة تغليف الملف مباشرة. | ريمكس |
| 10-bit | بعمق 10 بت | |
| Stream (noun), streaming | البث | |
| Stop casting | إيقاف البث | |
| Play on TV, cast | التشغيل على التلفزيون; Play on {device}: التشغيل على {device} | |
| Buffering / buffer | جارٍ التخزين المؤقت… / المخزن المؤقت | |
| Cache (disk, image) | ذاكرة التخزين المؤقت; clear: مسح ذاكرة التخزين المؤقت | التخزين المؤقت alone, which is buffering |
| Hardware acceleration | تسريع الأجهزة; hardware encoding: ترميز … بتسريع الأجهزة | |
| Playback engine / an engine | محرك التشغيل / مشغّل Samsung، مشغّل mpv، مشغّل VLC، مشغّل Shaka، مشغّل المتصفح | |
| Decoder | وحدة فك الترميز | |
| Seek bar, timeline | شريط التقدم | |
| Seek 10 s back / forward | رجوع 10 ث / تقديم 10 ث | |
| Rewind / Forward | ترجيع / تقديم | |
| Fullscreen / Exit fullscreen | ملء الشاشة / الخروج من ملء الشاشة | |
| Fill screen / Fit to screen (zoom) | تعبئة الشاشة / ملاءمة الشاشة | ملء الشاشة, which is fullscreen |
| Picture in picture | صورة داخل صورة | |
| Mute / Volume | كتم الصوت / مستوى الصوت | |
| Muted (a value) | مكتوم | |
| Volume boost / Audio filters: Standard, Night mode, Boost | تضخيم الصوت / مرشحات الصوت: قياسي، الوضع الليلي، تضخيم | |
| Loudness | شدة الصوت | مستوى الصوت, which is volume |
| Quiet dialogue / High dynamics | حوار خافت / ديناميكية عالية | |
| Speed / Normal | السرعة / عادية | |
| Chapter | الفصل (الفصول) | |
| Opacity | العتامة | الشفافية |
| Font: serif, sans-serif, monospace, small capitals | الخط: بزوائد، بلا زوائد، ثابت العرض، أحرف كبيرة مصغّرة | |
| Subtitle edge: none, uniform, shadow, raised, depressed | الحواف: بلا، إطار، ظل، بارز، غائر | |
| Transcribe / transcription | تفريغ نصي / التفريغ النصي | |
| Generate (a subtitle) | إنشاء | توليد |
| Stats for nerds | إحصاءات تقنية; its labels: معدل البت، المخزن المؤقت، الإطارات المفقودة، التوقفات، معدل النقل | |
| Throughput | معدل النقل | |
| Trailer | الإعلان التشويقي; (original) / (subtitled): (النسخة الأصلية) / (مترجم) | التريلر |
| Cast (actors) / Crew | طاقم التمثيل / فريق العمل | |
| Director | المخرج (person), الإخراج (credit) | |
| Actor / Creator / Writer (a role) | ممثل / مبتكر / كاتب | |
| Departments: acting, camera, directing, production, sound, writing | التمثيل، التصوير، الإخراج، الإنتاج، الصوت، الكتابة | |
| Filmography / Known for | قائمة الأعمال / أشهر أعماله | |
| Born / Died | تاريخ الميلاد / تاريخ الوفاة; with an age: (العمر: {age})، (عن عمر {age}) | |
| Studios | شركات الإنتاج / شركة الإنتاج | الاستوديوهات |
| Rating (score) / Age rating | التقييم / التصنيف العمري | |
| Synopsis, overview, summary | الملخص | |
| Tagline | العبارة الترويجية | الشعار, which is the logo |
| Air date / Release date | تاريخ العرض الأول / تاريخ الإصدار | |
| Poster / Backdrop / Logo / Thumbnail | الملصق / صورة الخلفية / الشعار / الصورة المصغرة | |
| Artwork | الصور | الأعمال الفنية |
| Metadata | البيانات الوصفية | الميتاداتا |
| Enrichment (metadata) | إثراء البيانات | |
| Fix the match, rematch | تصحيح المطابقة | |
| Media details (the file's codecs) | تفاصيل الملف | |
| Container (a file's) | الحاوية | |
| Edition (Director's Cut) / copy | الطبعة / نسخة | |
| Download / Upload | تنزيل / رفع | تحميل for download |
| Downloaded / Downloading | تم التنزيل / جارٍ التنزيل {percent}% | |
| Loading | جارٍ التحميل… | |
| Server | الخادم | السيرفر |
| Device | الجهاز | |
| TV, television | التلفزيون; several: أجهزة التلفزيون | التلفاز, الشاشة |
| A TV that is off | مطفأ | متوقف, which is a switch |
| Remote (control) | جهاز التحكم عن بُعد; the people driving a TV: أجهزة التحكم | الريموت |
| Phone / Computer | الهاتف / الحاسوب | الجوال, الموبايل |
| Browser | المتصفح | |
| Roku box | جهاز Roku | صندوق |
| Developer mode / password (Roku) | وضع المطوّر / كلمة مرور المطوّر | |
| Account | الحساب | |
| Profile | الملف الشخصي | البروفايل |
| Kids profile | ملف الأطفال، ملف شخصي للأطفال | Kids |
| User / Owner | المستخدم / المالك | |
| Admin (person) / Administration (section) | المسؤول / الإدارة | الأدمن |
| Dashboard | لوحة التحكم | |
| Permissions (of an account) | الأذونات | الصلاحيات |
| Sign in / Sign out / Create account | تسجيل الدخول / تسجيل الخروج / إنشاء حساب | |
| Password / Username / Email | كلمة المرور / اسم المستخدم / البريد الإلكتروني | |
| Session (signed-in device) | الجلسة (الجلسات النشطة) | |
| Sign-in provider | مزود تسجيل الدخول (مزودو تسجيل الدخول); Continue with {provider}: المتابعة باستخدام {provider} | |
| Link / Unlink (a sign-in provider) | ربط / إلغاء الربط | |
| Code (sign-in, pairing) | الرمز; a 4-digit code: الرمز المكون من 4 أرقام | الكود |
| PIN | رمز PIN; Set a PIN: تعيين رمز PIN | |
| Passkey | مفتاح المرور (مفاتيح المرور) | |
| Token (device, tunnel, OIDC, LLM) | الرمز المميز (الرموز المميزة); Max tokens: الحد الأقصى للرموز المميزة | |
| Issuer / Claim / Scope / Client secret (OIDC) | الجهة المصدرة / المطالبة / النطاق / سر العميل | |
| Group (identity provider) | المجموعة (المجموعات), only in sign-in settings | |
| Credentials (in a backup) | بيانات الاعتماد; password hashes: تجزئات كلمات المرور | |
| Pair a TV, link a device, Connect a device | ربط، ربط جهاز | إقران |
| Quick Connect | الاتصال السريع; in a sentence «الاتصال السريع» where it names the feature | Quick Connect |
| Direct connection | الاتصال المباشر | |
| Same network | على الشبكة نفسها | |
| Online / Unreachable, offline | متصل / غير متصل | |
| Invite / Invitation | دعوة; Invite a user: دعوة شخص | |
| Revoke (an invitation) | إبطال | إلغاء, which is Cancel |
| Join request | طلب انضمام; asked to join through {provider}: طلب الانضمام عبر {provider} | |
| Request (a title) | طلب (طلبات); My requests: طلباتي | |
| Approve / Deny (a request) | موافقة / رفض; approved: تمت الموافقة على | |
| Notification | إشعار (إشعارات) | |
| Push (notification channel) | الإشعارات الفورية، الإشعار الفوري | إشعارات الدفع |
| Mark as read / unread / Archive | تحديد كمقروء / تحديد كغير مقروء / أرشفة | |
| Settled (a notification) / Settled by {user} | تمت المعالجة / عالجه {user} | |
| Ready to watch (a request notification) | متاح الآن | جاهز للمشاهدة |
| Report a problem / Report (button) / a report | الإبلاغ عن مشكلة / إبلاغ / بلاغ (بلاغات) | تقرير, except a crash report |
| Reports (admin section) | البلاغات | |
| Dismiss / Resolve / Reopen (a report) | إغلاق / تحديد كمحلول / إعادة الفتح; states: مغلق / تم الحل / مفتوح | |
| Crash report | تقرير الأعطال | |
| Module | وحدة (وحدات), feminine | إضافة, موديول |
| Module states (badges) | مُفعَّلة / مُعطَّلة / مثبّتة / اختيارية / مطلوبة | |
| Store (of modules) | المتجر | |
| Registry / Registries (of modules) | السجل / سجلات الوحدات | السجلات alone, which is Logs |
| Extension point | نقطة التوسعة; answers / calls: تجيب عن / تستدعي; the point's name stays Latin | |
| Isolation (module sandbox) / Extended access | العزل: خارج عزل الوحدة / وصول موسّع | |
| Middleware (modules filtering connections) | وحدات التصفية | |
| Purpose phrase (modulePermissions.purpose*) | a bare masdar: جلب تفاصيل الأفلام والمسلسلات; the sentence adds من أجل {why}; Connects to {to}: تصل إلى {to} | |
| Native build (of a module) | بنية أصلية | |
| Folder / File | المجلد / الملف | |
| Scan (a library) | فحص; Scan all libraries: فحص كل المكتبات | مسح |
| Scan (a QR code) | مسح: امسح رمز QR | فحص |
| File analysis, probing | تحليل الملفات | |
| Job, background task | مهمة (مهام) | |
| Job run: Last / Next / History / Run now | آخر تشغيل / التشغيل التالي / سجل التنفيذ / التشغيل الآن | |
| Job status: running, succeeded, failed, cancelled | قيد التشغيل، نجح، فشل، تم الإلغاء | |
| Trigger: manual, scheduled, chained, file change | يدوي، مجدول، متسلسل، تغيّر ملف | |
| Cron expression / Edit schedule | تعبير cron / تعديل الجدولة | |
| Run (an action, a command) | تنفيذ | تشغيل, which is playback |
| Incremental / resumable | تزايدي / قابل للاستئناف | |
| Pipeline (processing) / element / stage / treatment / reprocess | مسار المعالجة / عنصر / مرحلة / معالجة / إعادة المعالجة | |
| Previews, storyboards (timeline thumbnails) | المعاينات | |
| Embedding (vector) | التضمين (التضمينات); Content embeddings: تضمينات المحتوى | |
| Fingerprint (mode) | البصمة، وضع البصمة | |
| Log, logs | السجلات | اللوغ |
| Log level: errors, warnings, info / Follow | الأخطاء، التحذيرات، المعلومات / متابعة مباشرة | |
| Backup / Restore | النسخ الاحتياطي، نسخة احتياطية / استعادة | |
| Scheduled backup | النسخ الاحتياطي المجدول | |
| Update (software) | تحديث; Update available: تحديث متاح | |
| Update channel / Canary / Stable | قناة التحديث / Canary / المستقرة (القناة المستقرة) | |
| Version / Build / Built / Commit / Branch | الإصدار / البنية / تاريخ البناء / الإيداع / الفرع | |
| v{version} in a sentence | الإصدار {version} | v{version} |
| What's new / Release notes / a fix | ما الجديد / ملاحظات الإصدار / إصلاح (إصلاحات) | |
| Binary (one Rust binary) | ملف تنفيذي | |
| Language / Interface language | اللغة / لغة الواجهة | |
| Network | الشبكة | |
| Host (network) / Rule / Destination | المضيف / القاعدة / الوجهة | |
| Block / Blocked / Allow (network) | حظر / محظور / السماح | |
| Proxy | الوكيل (proxy) on first use in a screen, then الوكيل | البروكسي |
| Bridge (WireGuard, VPN module) | النفق | |
| Kill switch (VPN) | مفتاح قطع الاتصال | |
| Connector (Cloudflare Tunnel) | الموصل | |
| Relay (the kroma.tv e-mail relay) | المرحّل (مرحّل kroma.tv) | |
| Checksum | المجموع الاختباري | |
| Volume (disk) | القرص (الأقراص) | وحدة, which is a module |
| Recycle bin | سلة المحذوفات | |
| Mb/s (in a sentence or chart) | ميغابت/ث | |
| Call (function, module, HTTP) / SQL statement | استدعاء / عبارة SQL | |
| Regular expression | تعبير نمطي | |
| Acquisition (the module, the admin section, the job category) | الاقتناء | Acquisition |
| Monitor, follow (a title) | مراقبة; monitored: قيد المراقبة (الأعمال قيد المراقبة); stop: إيقاف المراقبة; not monitored: بلا مراقبة | متابعة, which is Continue |
| Missing (episodes view) | الناقصة: الحلقات الناقصة، عرض «الناقصة»; missing and upgrade search: البحث عن النواقص والترقيات | المفقودة |
| Preset (network rules, monitored episodes) | إعداد مسبق (الإعدادات المسبقة) | |
| Indexer / Tracker | المفهرس (المفهرسات) / المتتبّع (المتتبّعات) | |
| Torrent / magnet link | تورنت / رابط magnet | |
| Release (torrent, NZB) | إصدار (إصدارات) | |
| Release group | فريق الإصدار | المجموعة, which is Collection |
| Custom format (Radarr sense) | تنسيق (مخصص) | |
| Quality profile / a quality, rung | ملف الجودة / مستوى جودة (مستويات الجودة) | الملف الشخصي |
| Cutoff (quality target) | الهدف | |
| Upgrade (quality) / improve | ترقية / تحسين | |
| Score (format score) | النقاط | |
| Seeders / leechers / peers / seeding / ratio | الموزّعون / المُنزِّلون / النظراء / قيد التوزيع / النسبة | |
| Blocklist / blocked | قائمة الحظر / محظور | |
| Download client | عميل التنزيل | برنامج التنزيل |
| Grab (a release, a button) | تنزيل; in a description: يجلب | |
| Naming template / token | القالب / المتغير | |
| AI / AI suggestions / AI provider | الذكاء الاصطناعي / اقتراحات الذكاء الاصطناعي / المزود (المزودون) | AI |
| LLM | نموذج لغوي كبير | |
| Recommendations | التوصيات | |
| Watch history | سجل المشاهدة | |
| Play count | {count} مشاهدة / مشاهدة واحدة / مشاهدتان / {count} مشاهدات | |
| Package (open source licenses) | حزمة (حزم) | |
| Open source licenses | تراخيص البرمجيات مفتوحة المصدر | |
| Source code / Repository | الشيفرة المصدرية / المستودع | |
| Platform / CPU / Memory | المنصة / المعالج / الذاكرة | |
| Privacy | الخصوصية | |
| About | حول | |
| Appearance: light, dark, system | المظهر: فاتح، داكن، النظام | |
| Background blur | تمويه الخلفية | |
| Keyboard layout / Space (a key) | تخطيط لوحة المفاتيح / مسافة | |
| Breadcrumb / Sidebar | مسار التنقل / الشريط الجانبي | |
| Quick access (the command menu) | الوصول السريع | |
| Voice search | البحث الصوتي; Speak now: تحدّث الآن… | |
| Quit KROMA? / Quit | الخروج من KROMA؟ / خروج | |
| Sponsor / Support (help) | دعم المشروع، دعم KROMA / المساعدة | |
| Become a tester (Google Play) | أصبح مختبِرًا | |
| E-mail greeting / sign-off | مرحبًا، at the start of the intro and the text; the text ends مع التحية،\n{name} | |
| Configured / none configured | مُعَدّ / لم يُعَدّ أي …; or turn it: لم يتم إعداد أي مزود | |
| Cancel / Save / Delete / Remove / Edit / Add | إلغاء / حفظ / حذف / إزالة / تعديل / إضافة | |
| Done / OK / Close / Back | تم / حسنًا / إغلاق / رجوع | |
| Next / Previous | التالي / السابق | |
| Retry, try again | إعادة المحاولة; in a sentence: أعد المحاولة | |
| Continue / Confirm / Apply / Submit | متابعة / تأكيد / تطبيق / إرسال | |
| Reset (a setting, a field) / Restore defaults | إعادة الضبط / استعادة الإعدادات الافتراضية | |
| Reset (a password, an access, a link) | إعادة تعيين | |
| Copy / Copied | نسخ / تم النسخ | |
| Clear (a field) | مسح | |
| Show more / Show all / Show all {count} / Learn more | عرض المزيد / عرض الكل / عرض الكل ({count}) / مزيد من المعلومات | |
| Read more / Show less | قراءة المزيد / عرض أقل | |
| Turn on / Turn off (verbs) | تفعيل / إيقاف | |
| Enable / Disable (a button) | تفعيل / تعطيل | |
| On / Off (state badges) | مُفعَّل / متوقف | |
| Enabled / Disabled | مُفعَّل / مُعطَّل | |
| Partly (a badge) | جزئيًا | |
| Optional / Required | اختياري / مطلوب | إجباري |
| Beta | تجريبي | بيتا |
| Default / Automatic | الافتراضي، افتراضي / تلقائي | |
| None (an option) | بلا | لا شيء |
| Unknown / Unlimited | غير معروف / غير محدود | |
| All (a filter) | الكل | |
| Yesterday / Today / Tomorrow / just now / Earlier | أمس / اليوم / غدًا / الآن / سابقًا | |
| Never | أبدًا | |
| Option values quoted in a hint | «تلقائي» | |
| Genre names (`genre.*`) | TMDB's Arabic, as TMDB spells it: حركة، مغامرة، رسوم متحركة، كوميديا، جريمة، وثائقي، دراما، عائلي، فانتازيا، تاريخ، رعب، موسيقى، غموض، رومانسية، خيال علمي، إثارة، حرب، غربي، فيلم تلفزيوني | a rewrite: KROMA matches stored genres against these labels |
| A genre TMDB sends in English (Action & Adventure, Kids, News, Reality, Sci-Fi & Fantasy, Soap, Talk, War & Politics) | an Arabic label of its own: حركة ومغامرة، أطفال، أخبار، تلفزيون الواقع، خيال علمي وفانتازيا، دراما اجتماعية، برامج حوارية، حرب وسياسة | |
| Language names (`lang.*`) | CLDR's Arabic (`Intl.DisplayNames('ar')`), definite and feminine: الإنجليزية، الفرنسية، الصينية المبسطة; a region in parentheses: الإسبانية (إسبانيا)، البرتغالية (البرازيل); CLDR's slips corrected (الكري, not الكرى; الكانتونية without vowels) | لغة هاواي, a phrase where a nisba exists |
| `vocab.*` (words the server recognises in a query or a synopsis, never shown) | the Arabic words with and without ال, since ال is part of the token: موسم, الموسم; `vocab.numbers` keeps nine cardinals, اثنان to عشرة; Latin commas between entries | a translation of the English list |
| `vocab.articles`, `vocab.abbreviations` | left out: Arabic has no free-standing article, and the abbreviation reader looks for letters with a case | ال, د. |

## Calques to avoid

| Written | Why it is wrong | Write |
|---|---|---|
| تم الحفظ بنجاح | *successfully* is noise | تم الحفظ |
| احفظ ملفك الشخصي (a button) | an imperative and an English possessive on a button | حفظ الملف الشخصي |
| إنشاء حسابي | *my* on a button | إنشاء حساب |
| من فضلك أدخل كلمة المرور | a favour asked on every instruction | أدخل كلمة المرور. |
| أنت جاهز تمامًا | *you are all set* | تم الإعداد، كل شيء جاهز |
| لم نتمكن من الوصول إلى الخادم | the product says *we* | تعذّر الوصول إلى الخادم. |
| فشل في تحميل الحلقات | فشل في as a sentence | تعذّر تحميل الحلقات. |
| خطأ: لم يتم العثور على الملف | an English colon for a status | تعذّر العثور على الملف. |
| {title} تمت إضافته | a placeholder first, an English order | تمت إضافة «{title}». |
| TMDB غير متاح | a Latin word first | خدمة TMDB غير متاحة |
| متصل بـ {device} | a tatweel | متصل بجهاز {device} |
| نُقلت هذه الصفحة | a passive that needs a vowel to be read | تم نقل هذه الصفحة |
| {count} أفلام for any count | one noun form for every number | the plural forms, or a label and a colon: الحلقات: {n} |
| لا شيء يتم تشغيله | *nothing is playing*, word for word | لا شيء قيد التشغيل |
| جاهز للمشاهدة | *ready to watch* | متاح الآن |
| تحديد كمشاهد بالفعل | *already*, carried for nothing | تمت المشاهدة |
| أنت على نفس الشبكة مثل خادمك | أنت, and *same … as* word for word | جهازك وخادمك على الشبكة نفسها |
| اكتشف (a tab or a section) | an imperative where a tab is a noun | اكتشاف |
| شاهد مرة أخرى (a button) | an imperative on a button | مشاهدة مجددًا; a row title may keep شاهد مجددًا |
| فيلم من نوع {genre} من أجلك | من أجلك, and a phrase where two words do | {genre} لك |
| الحلقة 3 من 10 شوهدت | an English passive | تمت مشاهدة 3 من 10 |
| +7، 13+ | an English age band, reversed by the line direction | من سن 7، من سن 13 |
| العنوان (A-Z) | an English sort label | أبجديًا |
| ممتاز!، رائع! | an exclamation the product does not need | the plain fact |
| شاشة (for the TV in a sentence) | a screen is a part of the TV | التلفزيون |

## Phrases the code puts together

- **A prefix and a suffix around a bold label** (`connect.orInAppPrefix`,
  `nav.connectDevice`, `connect.orInAppSuffix`) are read as one sentence:
  أو أدخل هذا الرمز في تطبيق KROMA ضمن **ربط جهاز**: . Keep the trailing space
  of the prefix.
- **A count and a label the code joins** (`reports.totalLabel`, `openLabel`:
  *12 reports · 3 open*) cannot follow the number's grammar. Write the
  singular, which is right for 1, 11 and above: بلاغ، مفتوح.
- **A count the source does not pluralise** (`discover.episodesN`,
  `notifications.repeatCount`, `notifications.media.added.body`,
  `form.tooShort`): a label and a colon reads right for every number:
  الحلقات: {n}، عدد المرات: {count}، تمت إضافة أعمال جديدة: {count}.،
  الحد الأدنى لعدد الأحرف: {min}.
- **A home row built from a genre or a person** (`content.genreForYou`,
  `withPerson`, `fromPerson`) holds a name the server inserts in Arabic: {genre}
  لك، بطولة {name}، من إخراج {name}.
- **An admin toast about a report** names what was acted on: تم إغلاق البلاغ عن
  «{title}», never «{title}» rejeté as French writes it.
- **A suffix the code appends** (`stats.volumeMuted`) keeps its leading space:
  " (مكتوم)".
- **The sign-in provider** goes after a preposition: عبر {provider}، باستخدام
  {provider}.
- **A job's description** is a sentence whose subject is the job: a masculine
  present verb (يبحث، ينقل، يعيد قراءة), and نجح, فشل as its states.

## Plurals

CLDR gives Arabic six categories: zero, one, two, few, many and other. `todo`
lists a plural message as an object with its `categories`.

| Category | Numbers | Form | Example (episode) | Example (movie) |
|---|---|---|---|---|
| bare key (= other) | 100-102, 200…, fractions | `{count}` + singular | `{count} حلقة` | `{count} فيلم` |
| `_zero` | 0 | a natural zero sentence | `لا توجد حلقات` | `لا توجد أفلام` |
| `_one` | 1 | singular + واحد / واحدة, no number | `حلقة واحدة` | `فيلم واحد` |
| `_two` | 2 | the dual, no number | `حلقتان` | `فيلمان` |
| `_few` | 3-10 | `{count}` + plural | `{count} حلقات` | `{count} أفلام` |
| `_many` | 11-99 | `{count}` + singular in the accusative | `{count} حلقة` (same as bare) | `{count} فيلمًا` |

- Always write the bare key, `_zero`, `_one`, `_two` and `_few`.
- Write `_many` where it differs from the bare key: a masculine noun takes the
  accusative tanwin there (`{count} فيلمًا`، `{count} مسلسلًا`، `{count} موسمًا`،
  `{count} عملًا`، `{count} إصلاحًا`، `{count} يومًا`). A noun in ة does not show
  it (`{count} حلقة`، `{count} ميزة جديدة`), so leave `_many` out.
- `_one`, `_two` and `_zero` drop `{count}` where Arabic does: حلقة واحدة،
  حلقتان، دقيقتان، ثانيتان.
- The nominative dual for a label (حلقتان، موسمان، ملفان); the dual in -ين only
  where the sentence's grammar asks for it (عرض العملين المتاحين).
- An adjective agrees with the counted noun: حلقة جديدة، حلقتان جديدتان،
  {count} حلقات جديدة، {count} إشعارًا جديدًا.
- واحد or واحدة follows the noun's gender: ملف واحد، حلقة واحدة، نواة واحدة.
- A plural message whose English never changes (*Studios*, a field label) still
  gives every category; most of them hold the same plural.

## Turns that make Arabic sound Arabic

- بعد for *yet*: لا توجد أفلام في المكتبة بعد.، لم يتم إعداد هذا الخادم بعد.
- لم يعد for *no longer*: لم يعد هذا الجهاز متاحًا.
- مجددًا for *again*, بعد قليل for *in a moment*: أعد المحاولة بعد قليل.
- بالفعل for *already*: هذا الجهاز مرتبط بالفعل بملف شخصي آخر.
- A colon for a cause or a result: يجب أن يكون KROMA مفتوحًا على التلفزيون:
  إذا انتقل إلى مصدر آخر، يختفي من القائمة.
- قيد + masdar for a state that lasts: قيد التشغيل، قيد المشاهدة، قيد المراقبة.
- The idafa instead of a preposition chain: إعدادات الإشعارات، لغة الصوت، دقة
  الصور.
- ما for *what* in a heading or a hint: ما الجديد، ما المشكلة؟، ما تشغّله الآن
  سيظهر على {device}.
- الشبكة نفسها, not نفس الشبكة, in a careful sentence.
- إن or إذا with a result clause in ف: إذا استمر الرفض، فمالك الخادم لم يمنحك
  الوصول إلى هذه المكتبة.
- Several verbs joined by و in one sentence, where English lists clauses with
  commas: يعيد فحص المجلدات، ويزامن قاعدة البيانات، ثم يبدأ تحليل الملفات.
