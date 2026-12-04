# Telefonda tekshirish

Toza'ning haqiqiy kodi (`overlay/src/lib/toza/`) haqiqiy Chromium'da, telefon emulyatsiyasida sinaladi:
sensorli ekran, mobil UA, telefon o'lchami, soxta mikrofon (Chrome o'zi ovoz beradi).

| Qurilma (`--project`) | Nima |
|---|---|
| `android` | Pixel 7, mobil Chrome |
| `android-pc` | o'sha telefon, Chrome «Kompyuter versiyasi» yoqilgan: UA kompyuterniki, sensorli ekran qoladi (#35 dagi xato) |
| `iphone` | iPhone 14 o'lchami va UA'si |
| `desktop` | oddiy kompyuter, taqqoslash uchun |

## Nima tekshiriladi
- **Ovoz yozish** (`specs/voice.spec.ts`): bosib turib yozish, chapga surib bekor qilish, yuqoriga surib qulflash, qisqa bosish (dumaloq video);
  yozish paytidagi matn paneli ekranga sig'adimi, yozish maydonining ustidami, tugmalar barmoqqa yetarlimi; to'lqin animatsiyasi ovozga javob beradimi;
  telefonda brauzer tanishi ishga tushmaydimi (mikrofonni band qiladi); «Yuborish» ovoz o'rniga matn yuboradimi; til menyusi; diktovka tugmasi;
  kelgan ovozli xabarni matnga aylantirish; kompyuterda brauzer tanishi xato bersa modelga o'tish.
- **Tezlik** (`specs/speed.spec.ts`): chat ochilganda arxivni o'qish (oldingi va yangi usul, haqiqiy IndexedDB'da, 5000 xabar ± 30 ta rasm), eski arxivning yangi versiyaga o'tishi, chatlarni oldindan yuklash (soxta 300 ms server bilan). Raqamlar: `screens/<qurilma>/tezlik.json`.
- **Qo'ng'iroq oynasi** (`specs/calls.spec.ts`): aloqa belgisi, «Toza rejimi» tugmasi, aloqa yomonlashganda belgi.
- Har sinovda sahifada JS xatosi bo'lmasligi.

## Qanday ishlaydi
tweb (Telegram Web K) va Telegram'ga kirish kerak emas: `harness/` Toza modullarini esbuild bilan yig'adi, tweb modullari o'rniga
`harness/stubs/` dagi kichik soxtalarini qo'yadi va oddiy chat sahifasini beradi (`harness/entry.ts` tweb'ning ChatRecording'i qiladigan
ishni takrorlaydi: mikrofonni olib `tozaRecStart(source)` / `tozaRecStop()` ni chaqiradi). Brauzer nutqni tanishi (`harness/fakes.js`) va
qurilmadagi Whisper modeli (`specs/helpers.ts → FAKE_TF`) soxta: internetdan hech narsa yuklanmaydi.

Toza moduli yangi tweb modulini import qilsa, yig'ish «Sinov uchun soxtasi yo'q: …» deb to'xtaydi: `harness/stubs/` ga qo'shib, `harness/build.mjs → STUBS` ga yozing.

## Ishga tushirish
```bash
cd tests/phone
npm ci
npx playwright install chromium   # bir marta (Claude bulut sessiyasida kerak emas, brauzer bor)
npx playwright test               # hammasi, ~1,5 daqiqa
npx playwright test --project android -g "yozish"   # bittasi
```
Skrinshotlar: `tests/phone/screens/<qurilma>/<nom>.png`. GitHub'da: Actions → «Telefonda tekshirish» → Artifacts.

Chegarasi: Telegram'ning o'zi (kirish, haqiqiy chat, haqiqiy qo'ng'iroq) bu yerda yo'q; tweb ichidagi ulanish joylari (`patches/`)
yig'ishda (`build.sh`) tekshiriladi.
