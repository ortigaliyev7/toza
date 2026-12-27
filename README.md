# Toza

Telegram akkauntini brauzerdan ulaydigan klient. **Premium shart emas**: foydalanuvchi o'z telefoni va kodi bilan kiradi, sessiya faqat uning brauzerida turadi.

Asos: [morethanwords/tweb](https://github.com/morethanwords/tweb) (Telegram Web K), litsenziya **GPL-3.0** (shu repo ham GPL-3.0, manba ochiq).
Web K to'liq ko'chirilmaydi: `build.sh` uni aniq versiyada (`TWEB_REF`) yuklaydi, `overlay/` dagi o'zgartirishlarimizni qo'yadi, nomini «Toza» ga almashtiradi va yig'adi.

## Ko'rinish va ishonch
`brand.mjs` (build vaqtida): Telegram logotipi o'rniga Toza belgisi, «Sign in with Toza», birinchi kirishdan oldin qisqa tushuntirish (`overlay/toza-intro.html`: nima ulanadi, ma'lumot qayerga ketadi, ogohlantirish; Sharpa ichida ochilganda ko'rsatilmaydi, kirish darrov boshlanadi) va asosiy CSS yuklanmasa «Qayta yuklash» oynasi (uslubsiz sahifa o'rniga).

## Toza zaxirasi (o'chirilgan xabarlarni saqlash va tiklash)
Chap menyu → **Toza zaxira**. Yoqilgach brauzer xabarlarni (matn) mahalliy arxivga (IndexedDB) yozadi: yangi, tahrirlangan va o'chirilganlarini. Arxiv **shifrlanib** Sharpa serveriga yuklanadi (nol bilim: shifrlash kaliti serverga berilmaydi). Yangi qurilmada tiklash kodi bilan arxiv tiklanadi.
- Kod: `overlay/src/lib/toza/` (`core.ts` — kalit/shifrlash/arxiv/sinxronlash, tweb'ga bog'liq emas; `hooks.ts`, `ui.ts`, `idb.ts` — tweb bilan bog'lash). tweb'ga o'zgartirish: `patches/0001-toza-menu.patch`.
- Server: Sharpa bot servisidagi `/tb/*` (shifrlangan bo'laklar ombor kanalida saqlanadi).
- Fayllar (Sharpa obunasida): rasm, video, dumaloq video, ovoz, GIF, musiqa, hujjat (nomi bilan), stiker (.webp/.webm; animatsiyali .tgs saqlanmaydi). Chegaralar: `core.ts → MEDIA_MAX_BYTES`.
- Bo'shliqni to'ldirish: Toza ochilganda, yopiq paytda kelgan xabarlar shaxsiy chatlar tarixidan olinib arxivga yoziladi (`hooks.ts → backfill`, 40 tagacha chat). Yopiq paytda kelib, o'sha zahoti o'chirilgan xabarni qaytarib bo'lmaydi.
- Sinov: `node --experimental-strip-types --test tests/core.test.mjs`.

## Telefonda tekshirish
Toza kodi Android/iPhone emulyatsiyasida avtomatik sinaladi (ovoz yozish, matnga aylantirish, diktovka, qo'ng'iroq oynasi) va skrinshot olinadi: `cd tests/phone && npm ci && npx playwright test`. GitHub'da har PR'da o'zi ishlaydi (`.github/workflows/phone.yml`). Tafsilot: `tests/phone/README.md`.

## Google Play ilovasi
`android/` — Trusted Web Activity (paket `uz.toza.app`), obuna Google Play Billing orqali (`overlay/src/lib/toza/play.ts`). Qoidalar rejimi (`isStrict`): Telegram API shartlari 1.4 bo'yicha ko'rinmas rejim va bir martalik media o'chiq (faqat Play ilovasida; saytda `STRICT_WEB = false`). Hujjatlar va egasi bajaradigan qadamlar: `docs/play/` (`QADAMLAR.md`). Railway: `ANDROID_SHA256` (assetlinks). Sahifalar: `/privacy.html`, `/terms.html`, `/delete.html` (`site/`).

## Kalitlar
`api_id` / `api_hash` — `my.telegram.org` dan (ilova nomi «Toza»). Repoga YOZILMAYDI: mahalliy yig'ishda `.env.local` (`.env.example` ga qarang), Railway'da Variables. Zaxira serveri: `VITE_TB_URL` (Sharpa bot servisining ochiq manzili; botda `TB_ORIGINS` = Toza manzili).

## Yig'ish
```bash
./build.sh        # natija: dist/
```

## Railway
1. New → GitHub Repo → `ortigaliyev7/toza` (Root Directory kerak emas, Dockerfile repo ildizida).
2. **Variables**: `VITE_API_ID`, `VITE_API_HASH`, `VITE_TB_URL`.
3. **Networking → Generate Domain**. Yig'ish ~3–5 daqiqa.

## Sharpa ichida ochish
Toza Sharpa Mini App ichida to'liq ekranli iframe sifatida ochiladi (kirish ham shu yerda). `FRAME_ANCESTORS` (Railway Variables, bo'sh joy bilan) — Toza'ni qaysi saytlar ichiga joylashtirish mumkinligi; standart: Sharpa botining manzili va Telegram. Sharpa manzili boshqacha bo'lsa — shu o'zgaruvchini yangilang.

## Qoidalar (Telegram API shartlari)
Ommaviy xabar/spam yo'q, foydalanuvchi sessiyasi serverga yuborilmaydi, «Telegram» nomi va belgisi ilova nomi/belgisida ishlatilmaydi (o'z logotipimiz kerak).

## Qo'shimcha imkoniyatlar (Toza zaxira oynasida)
Hammasi **brauzer ichida** ishlaydi, xabar matni serverga yuborilmaydi (zaxira nol bilim bo'lib qoladi):
- **Qidiruv**: saqlangan matn va tahrir tarixidan; chat, «faqat o'chirilgan» filtri (`tools-core.ts → searchArchive`).
- **Statistika**: jami, chat bo'yicha joy, oxirgi 30 kun, eng faol soat (`computeStats`).
- **Eksport**: chatni `.txt` yoki to'liq `.html` (rasm/ovoz/video ichiga joylangan; matn HTML-xavfsiz).
- **Shablonlar**: tezkor javoblar (localStorage), yozish maydoniga qo'yish; rejalashtirib yuborish — Telegram'ning o'z imkoniyati.
- **Qulf (PIN)**: `toza-intro.html` ichida (PBKDF2-SHA256 150 000 aylanish); Toza ochilganda va fonda turgach so'raydi. Xabarlarni shifrlamaydi.
- **Chatda o'chirilgan xabarlar o'z joyida** (`ghost.ts`): bubblelar orasiga «ko'lanka» blok (matn, ovoz/rasm/video, oldingi tahrirlar) qo'yiladi; qo'shimcha: ochiq chatda «O'chirilgan: N» belgisi (bosilsa shu chatning ro'yxati).

Qoidalar: tweb GPL-3.0 (kod ochiq qoladi), Telegram brendi/logotipidan foydalanilmaydi, spam/avtomatlashtirilgan suiiste'mol yo'q, tweb pin qilingan commit'da, o'zgartirishlar kichik (`overlay/` + `patches/`). Sinov: `node --experimental-strip-types --test tests/core.test.mjs`.

## Premium dizayn va animatsiya tizimi
Toza sozlamalari → Ko'rish → **Premium dizayn** (`overlay/src/lib/toza/ds.ts`, uslublar `ds-css.ts`, toza mantiq `ds-core.ts`, imo-ishoralar `gestures.ts`):
- Ranglar tweb'ning o'z `applyAppColor` funksiyasi orqali: aksent iOS ko'k `#0A84FF`, kunduzi yumshoq kulrang fon, tunda grafit (`#151618`/`#1E1F22`). Rangli/maxsus mavzuda fon saqlanadi. Shrift: SF Pro (Apple), boshqalarda Inter (`overlay/public/assets/fonts/inter/`, OFL).
- Vaqtlar (`MOTION`): tugma 120 ms, mikro 180, chat 300, pastki oyna 360, sahifa 380, chegara 450. Prujina CSS `linear()` bilan (GPU'da), 3% dan ortiq sakramaydi. tweb'ning JS bilan vaqtlangan o'tishlari davomiyligi o'zgarmaydi, faqat egri chizig'i.
- Daraja: Reduce Motion yoki Telegram'da animatsiyalar o'chiq → harakat yo'q; kuchsiz qurilma (xotira, yadro, trafik tejash, batareya < 15%, sekin kadrlar) → shisha va murakkab effektlar o'chadi.
- Chatni chapga surish: Arxiv / O'chirish (tweb'ning `editPeerFolders` va o'chirish oynasi); papkalar bo'lsa «avto» rejimda o'chiq. Tortib yangilash: `forceGetDifference`. Ulanish holati paneli, badge/yangi xabar signali, yuborilgan xabar animatsiyasi, tebranish (Android Vibration API, iOS 18+ switch).
- Sinov: `tests/ds.test.mjs`, `tests/phone/specs/design.spec.ts` (sahifa `harness/ds.html`).

## Tozachi — jonli hamroh (Toza Living Mascot System)
Toza sozlamalari → Ko'rish → **Tozachi**. Kod: `overlay/src/lib/toza/mascot.ts` (ishga tushirish, joylashuv, tweb hodisalari, sinxronizatsiya), `mascot-core.ts` (toza mantiq: holatlar, Event Manager, protokol; `tests/mascot.test.mjs`), `mascot-3d.ts` + `mascot-3d-core.ts` (haqiqiy 3D personaj: shakllar qurilmada hisoblanadi, bitta umumiy WebGL konteksti, kutubxonasiz; harakatlar prujina bilan aralashadi), `mascot-svg.ts` (WebGL bo'lmagan qurilmalar uchun zaxira vektor personaj), `mascot-css.ts` (animatsiyalar), `mascot-ui.ts` (sozlamalar: oddiy qismi — tayyor Tozachilar, rang, harakat miqdori, ism, o'z rasmi, sayr; qolgani «Ko'proq sozlash» ichida).

Qachon ko'rinadi (`behavior.where`): odatda «Kerak paytda» — chatlar ro'yxatida jim turadi, shaxsiy chatda faqat suhbatdoshning Tozachisi kelganda chiqadi; Yangiliklar, Profil, sozlamalar, qidiruv, ochiq oynalar ustida va klaviatura ochiqligida yashirin. «Doim» — hamma ekranda. Salomlashish kuniga bir marta.

O'z rasmidan Tozachi: rasm brauzerda kichraytiriladi, chetga ulangan bir xil fon olib tashlanadi (`removeBackground`), WebP data URL sifatida sozlamalarga (va Toza zaxirasiga) yoziladi; suhbatdoshga yuborilmaydi. Mehmonga borish: `visit` paketi faqat tayyor gap raqami (`t`), ism (`nm`) va ko'rinish kodini olib boradi, erkin matn yuborilmaydi. Animatsiya qoidalari: `.claude/skills/animate` va boshqalar (Emil Kowalski, MIT).
- Animatsiya: Rive o'rniga SVG + CSS/Web Animations (yangi kutubxona yo'q, ~25 KB). Holatlar mashinasi, kirish parametrlari (`data-face/eyes/mouth/prop/motion`), holatlar orasida aralashtirish (joriy pozadan WAAPI bilan), ko'z bilan kuzatish, nafas, ko'z qisish, xarakterga qarab takrorlanmaydigan mikroharakatlar.
- Hodisalar: `app_open, chat_open, typing, long_typing, message_sent, waiting_reply, message_received, message_deleted, message_edited, search, screen_transition, backup_started, offline, error, success` (+ `window` hodisasi `tozachi` boshqa modullar uchun). Ustuvorlik, navbat (2,5 s), takrorni to'xtatish.
- Ikki foydalanuvchi: Telegram'ning real vaqt kanali — `messages.setTyping` + `sendMessageEmojiInteraction` (`dataJSON` ichida `{v:1,a:[],tozachi:{k,n,r?,e?,l?}}`). O'z serverimiz kerak emas, sherik Telegram tomonidan tasdiqlangan. Faqat shaxsiy chatda; ko'rinmas rejimda va Play ilovasining qoidalar rejimida yuborilmaydi. Rasmiy ilovalar `a: []` ni e'tiborsiz qoldiradi.
- Saqlash: `localStorage.toza_mascot`; Toza zaxirasi yoqilgan bo'lsa shifrlangan `~tozachi` yozuvi (yangi qurilmada zaxira tiklanganda qaytadi).
- Qo'shimchalar: kunlik kayfiyat (`toza_mascot_mood`, sherikka `m` maydonida), tozalash yordamchisi (`cleaner.ts` → `tozachi` hodisasi `cleanup`), yutuqlar (`toza_mascot_stats`, `ACHIEVEMENTS`), Premium aksessuarlar (`PREMIUM`, `toza_biz_paid`), ovozli xabarda og'iz (`dict.ts` → `toza-rec`), bayramlar (`holidayFor`: Yangi yil, Navro'z, Ramazon/hayit — `Intl` islomiy taqvimi), stikerlar (`mascot-stickers.ts`: `messages.uploadMedia` + `stickers.createStickerSet`).
- Telefon sinovi: `tests/phone/specs/mascot.spec.ts` (ikki alohida brauzer konteksti = ikki foydalanuvchi).

## Toza sozlamalari
Chap menyu → **Toza sozlamalari** (`overlay/src/lib/toza/settings.ts`, sozlamalar `prefs.ts`, hammasi localStorage'da):
- **Ko'rinmas rejim**: «o'qildi» (va ovoz «tinglandi») yubormaslik, «yozmoqda» yubormaslik, doim «offlayn», hikoyani yashirin ko'rish. tweb ishchisida (`patches/0002-toza-ghost.patch`, bayroqlar `flags.ts`): o'qish faqat mahalliy bo'ladi; chatdagi «👁 O'qildi yuborish» tugmasi yoki «O'qilgan deb belgilash» serverga yuboradi.
- **Bir martalik media**: ixtiyoriy (standart o'chiq), zaxira + obuna bilan saqlanadi, ro'yxati shu oynada.
- **Hikoyalar**: kontaktlarning hozirgi hikoyalarini rasm/video qilib yuklab olish.
- **Kalit so'zlar**: belgilangan so'z chiqsa ekranda/tizim bildirishnomasi bilan xabar (`tools-core.ts → matchKeyword`).
- **Lotin ↔ Kirill**: o'girgich va yozish maydonida Alt+K / Alt+L (`translit.ts`).
- Tarjima, bir nechta akkaunt (3 tagacha), chat papkalari, shrift o'lchami va fon — tweb'ning o'zida bor, oyna ularga yo'l ko'rsatadi.
- Eksport: .txt, .html, PDF (chop etish oynasi orqali), JSON (bitta yoki hamma chatlar).

## Toza profilim
Chap menyu → **Toza profilim**: Toza holati (zaxira, PIN qulf, xabar berish, hajm), shaxsiy status/belgi/rang mavzusi (faqat shu brauzerda), chatlar boshqaruvi va xavfsizlik tarixi. Sharpa bilan bog'liq emas.

## Avtomatik yangilanish
Har yig'ishda `build.sh` versiya belgilaydi (`VITE_TOZA_BUILD`: Railway commit SHA yoki vaqt) va `dist/toza-version.txt` yozadi. Ochiq Toza har 5 daqiqada va ekranga qaytganda shu faylni tekshiradi (`overlay/src/lib/toza/update.ts`):
- Toza fonda bo'lsa: darrov qayta yuklanadi. Ekranda bo'lsa: 10 soniyalik ogohlantirish («Hozir» / «Keyinroq»). Foydalanuvchi yozayotgan, oyna ochiq yoki ovoz/video ijro bo'layotgan bo'lsa kutadi.
- Qayta ochilgach bir marta **«Toza yangilandi»** oynasi chiqadi. Matni `toza-changelog.json` ning birinchi yozuvidan olinadi: **har deploydan oldin shu faylga yangi yozuv qo'shing** (eng yangisi tepada).
