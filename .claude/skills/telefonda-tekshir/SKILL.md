---
name: telefonda-tekshir
description: Toza'da telefonda ko'rinadigan yoki ishlaydigan narsani (ovoz yozish, matnga aylantirish, diktovka, qo'ng'iroq oynasi, sensorli tugmalar, overlay/src/lib/toza/*) o'zgartirgandan keyin va PR ochishdan oldin ishlating: Android/iPhone emulyatsiyasida avtomatik sinov va skrinshot.
---

# Telefonda tekshir

Toza foydalanuvchilarining ko'pi telefonda. Kompyuterda ishlagan narsa telefonda buzilishi mumkin (masalan #35: Android Chrome
«Kompyuter versiyasi» bilan o'zini kompyuter deb ko'rsatdi va yozish paytidagi matn chiqmadi). Shuning uchun `overlay/` yoki `patches/`
dagi har o'zgarishdan keyin, PR ochishdan oldin quyidagini bajaring.

## 1. Sinovlarni ishga tushiring
```bash
cd tests/phone && npm ci --silent && npx playwright test
```
- Bulut sessiyasida Chromium bor, `playwright install` kerak emas. Kompyuterda bir marta: `npx playwright install chromium`.
- Bitta qurilma yoki sinov: `npx playwright test --project android-pc -g "yozish"`.
- Qurilmalar: `android`, `android-pc` (Kompyuter versiyasi), `iphone`, `desktop`. Tafsilot: `tests/phone/README.md`.
- Mantiq sinovlari ham: `node --experimental-strip-types --test tests/*.test.mjs` (repo ildizidan).

## 2. Skrinshotlarni o'zingiz ko'ring
`tests/phone/screens/<qurilma>/*.png` ni Read bilan oching (kamida o'zgargan joyga tegishlilarini, `android` va `android-pc` da).
Qarang: matn kesilmaganmi, tugma ekrandan chiqmaganmi, panel klaviatura/yozish maydoni ustiga tushmaganmi, tungi mavzuda o'qiladimi.

## 3. Yangi narsa qo'shsangiz — sinovini ham qo'shing
- Telefonga tegishli yangi imkoniyat (tugma, panel, oyna, sensorli harakat) uchun `tests/phone/specs/` ga sinov yozing:
  `tz` fixture'i sahifani ochadi; `startRecording`, `finger` (bosib turish/surish), `expectOnScreen`, `shot` — `specs/helpers.ts` da.
- Toza moduli yangi tweb modulini (`@lib/...`) import qilsa, `tests/phone/harness/stubs/` ga soxtasini qo'shing va `harness/build.mjs → STUBS` ga yozing.
- Sinov sahifasidagi soxta chat (`harness/entry.ts`) tweb'dagi chaqiruv joylarini (`patches/`) takrorlaydi: patch'da chaqiruv o'zgarsa, shu yerda ham o'zgartiring.
- Tuzatilgan xato uchun: avval xatoni qaytaradigan sinov yozing, u eski kodda yiqilishini tekshiring, keyin tuzating.

## 4. Natijani ayting
- Hammasi o'tsa: PR tavsifiga «Telefonda tekshirildi: N ta sinov, 4 qurilma» va 1–2 ta muhim skrinshotni foydalanuvchiga biriktiring
  (`/mnt/project-files/` ga ko'chirib).
- Yiqilsa: tuzatmaguncha PR'ni «tayyor» qilmang. Faqat yiqilgan sinovni qayta ishga tushiring.
- GitHub'da «Telefonda tekshirish» ishi (`.github/workflows/phone.yml`) har PR'da o'zi ishlaydi; skrinshotlar Artifacts'da.

## Bu nimani tekshira olmaydi
Telegram'ga kirish, haqiqiy chat va haqiqiy qo'ng'iroq (tweb'ning o'zi) bu yerda yo'q. tweb'ga ulanish (`patches/`) `./build.sh` da tekshiriladi.
Haqiqiy telefon mikrofoni/brauzeri bilan bog'liq gumon bo'lsa, foydalanuvchidan telefonda sinab ko'rishni so'rang va nima qilishni aniq yozing.
