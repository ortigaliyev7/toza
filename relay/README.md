# Toza ko'prigi: Rossiya va Telegram to'silgan tarmoqlar uchun

Oddiy foydalanuvchi hech narsa sozlamaydi. Toza har ochilganda o'zi tekshiradi:

- Telegram ochiq bo'lsa (masalan, O'zbekistonda), to'g'ridan ulanadi.
- Telegram ochilmasa yoki telefon soati Rossiya vaqt zonasida bo'lsa (u yerda Telegram sekinlashtirilgan), Toza o'zi eng tez ishlayotgan ko'prikni tanlaydi va bir marta qayta yuklanadi. Pastda «Toza o'zi ko'prik orqali ulandi» degan xabar chiqadi.
- Tarmoq almashsa (Wi-Fi ↔ mobil internet) va hozirgi yo'l ishlamay qolsa, o'zi boshqasiga o'tadi.

Ko'prik ichini o'qiy olmaydi: Telegram ulanishi MTProto bilan shifrlangan, ko'prik faqat shifrlangan baytlarni uzatadi. Ko'prik faqat Telegram'ning web serverlariga (kws1…kws5) o'tkazadi, boshqa saytlar uchun ochiq proksi emas.

Foydalanuvchi xohlasa: Toza sozlamalari → Aloqa va qo'ng'iroqlar → Toza ko'prigi → «Avtomatik / Doim ko'prik / O'chiq» va «Aloqani tekshirish».

## Ko'priklar qayerdan keladi

1. **Toza serverining o'zi (Railway).** Hech narsa qilish shart emas: PR birlashtirilib Railway qayta yig'gach, darhol ishlaydi.
2. **Zaxira ko'priklar (ixtiyoriy, tavsiya etiladi).** Chet eldagi arzon VPS. Railway manzili Rossiyada to'silib qolsa yoki trafik ko'payib Railway hisobi oshib ketsa, ilovalar o'zi zaxiraga o'tadi. Ro'yxat Railway'dagi `TOZA_RELAYS` o'zgaruvchisidan olinadi, shuning uchun server qo'shish yoki almashtirish uchun ilovani yangilash kerak emas.

## Zaxira ko'prik o'rnatish (10 daqiqa)

1. **VPS ijaraga oling** (Rossiyadan tashqarida): 1 vCPU, 1 GB RAM, **Ubuntu 24.04**, oyiga taxminan 4–6 $. Masalan Hetzner Cloud (Helsinki yoki Falkenstein), Vultr, DigitalOcean. Turli kompaniyalarda 2 ta bo'lsa yanada ishonchli: biri to'silsa, ilova ikkinchisiga o'tadi.
2. Panelda serverning **IP manzili** va **root paroli** (yoki SSH kaliti) beriladi. Firewall bo'lsa **80**, **443**, **3478** (TCP va UDP), **5349** (TCP) va **49160–49960** (UDP) portlarni oching.
3. Kompyuterda terminal oching (Windows: PowerShell) va serverga kiring:
   ```
   ssh root@SERVER_IP
   ```
4. Bitta buyruqni ishga tushiring:
   ```
   curl -fsSL https://raw.githubusercontent.com/ortigaliyev7/toza/claude/exciting-goodall-7bsv04/relay/install.sh | bash
   ```
   Skript nginx, bepul HTTPS sertifikati va qo'ng'iroqlar uchun TURN serverni (coturn) o'rnatadi. Domen sotib olish shart emas: `1-2-3-4.sslip.io` ko'rinishidagi bepul manzil ishlatiladi. O'z domeningiz bo'lsa (A yozuvi shu IP'ga): `... | bash -s relay.sizningdomen.uz`.
5. Oxirida skript **manzilni** yozadi (masalan `1-2-3-4.sslip.io`). Brauzerda `https://shu-manzil/` ochilsa «toza relay ok» chiqadi.
6. **Railway** → Toza xizmati → **Variables** → `TOZA_RELAYS` = shu manzil (bir nechta bo'lsa bo'sh joy bilan) → **Deploy**.

Tekshirish: `https://<toza-manzili>/toza-relays.json` da manzilingiz ko'rinadi. Ilovada: Toza ko'prigi → «Aloqani tekshirish» har bir ko'prikka ulanish vaqtini ko'rsatadi.

## Bilish kerak

- **Qo'ng'iroqlar** (ovoz/video) Toza serveri (Railway) orqali o'ta olmaydi: Railway UDP'ni qo'llamaydi. Zaxira VPS qo'yilsa, cheklangan tarmoqdagi Toza foydalanuvchilari uning TURN serveridan ham foydalanadi: login ilovaga o'zi keladi (`https://<ko'prik>/turn.json`, har 3 soatda yangilanadi), hech kim hech narsa sozlamaydi. UDP yopiq bo'lsa TCP (3478) yoki TLS (5349) orqali ulanadi. Telegram'ning o'z serverlari ham sinaladi, qaysi biri ishlasa o'sha tanlanadi.
- Oldin o'rnatilgan ko'prikka TURN qo'shish uchun o'sha buyruqni yana bir marta ishga tushiring.
- **Guruh qo'ng'iroqlari va efirlar** Telegram serverlariga to'g'ridan boradi, TURN ularga yordam bermaydi.
- **Trafik**: ko'prik orqali o'tgan rasm va videolar serveringiz trafigini sarflaydi (TURN orqali o'tgan video qo'ng'iroq soatiga taxminan 1–2 GB). Railway trafik uchun alohida haq oladi; VPS'larda odatda oyiga 1–20 TB kiradi. Foydalanuvchilar ko'paysa, zaxira VPS qo'shib, yukni ularga o'tkazish arzonroq.
- **Toza saytining o'zi** (Railway manzili) Rossiyada to'silsa, ilova umuman ochilmaydi: ko'prik bunga yordam bermaydi. Bunday holda o'z domeningizni ulash kerak bo'ladi.
- Ko'prikni o'chirish: Railway'da `TOZA_RELAYS` dan olib tashlang va Deploy qiling. Ilovalar keyingi ochilishda boshqasini tanlaydi.
