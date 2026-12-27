// Xavfli fayl va havolalarni aniqlash (sof mantiq: DOM ham, tweb ham yo'q — node sinovlari tests/guard.test.mjs).
// UI va ulanish: guard.ts. Qaror darajalari:
//   ok    — oddiy ochiladi;
//   warn  — ochishdan oldin ogohlantirish va aniq tasdiq (qisqartirilgan, yashirin, shubhali, APK havola);
//   block — ochilmaydi (soxta/fishing sayt, brend nomini o'g'irlagan domen, javascript: va h.k.).

export type Level = 'ok' | 'warn' | 'block';
/** Ogohlantirish turi: oynaning sarlavhasi va matni shunga qarab tanlanadi. */
export type Kind = 'phish' | 'file' | 'hidden' | 'suspect';
export type Verdict = {level: Level; kind: Kind; host: string; reasons: string[]};

// ---------------------------------------------------------------- fayllar

/** Ilova o'rnatuvchilari va bajariladigan fayllar: o'zi yuklanmaydi, bosilganda ogohlantiriladi. */
export const DANGER_EXT = [
  'apk', 'apks', 'xapk', 'apkm', 'aab',               // Android ilovalari
  'exe', 'msi', 'msix', 'bat', 'cmd', 'com', 'scr', 'pif', 'cpl', 'hta', 'vbs', 'vbe', 'wsf', 'ps1', 'lnk', 'jar', // Windows
  'dmg', 'pkg', 'app', 'ipa', 'deb', 'rpm', 'sh', 'run'   // macOS / iPhone / Linux
];
const DANGER_MIME = /^application\/(vnd\.android\.package-archive|x-msdownload|x-msi|x-ms-installer|x-dosexec|java-archive|x-apple-diskimage)\b/i;
const APP_EXT = new Set(['apk', 'apks', 'xapk', 'apkm', 'aab', 'ipa']);
const MEDIA_EXT = /^(jpe?g|png|gif|webp|heic|mp4|mov|avi|mkv|mp3|ogg|m4a|wav|pdf|docx?|xlsx?|pptx?|txt|zip|rar)$/i;

export const extOf = (name = '') => { const m = /\.([a-z0-9]{1,8})\s*$/i.exec(String(name)); return m ? m[1].toLowerCase() : ''; };

export type FileVerdict = {danger: boolean; app: boolean; ext: string; disguised: boolean};
/** Fayl nomi/turi bo'yicha: APK, EXE … xavfli. «rasm.jpg.apk» kabi niqoblanganini ham aytadi. */
export function checkFile(name?: string, mime?: string, extHint?: string): FileVerdict {
  const ext = (extHint || extOf(name)).toLowerCase();
  const danger = DANGER_EXT.includes(ext) || DANGER_MIME.test(mime || '');
  const parts = String(name || '').toLowerCase().split('.');
  const disguised = danger && parts.length > 2 && MEDIA_EXT.test(parts[parts.length - 2]);
  return {danger, app: APP_EXT.has(ext) || /android\.package-archive/i.test(mime || ''), ext: ext || 'apk', disguised};
}

// ---------------------------------------------------------------- domenlar

/** Telegram'ning o'z manzillari: tekshirilmaydi (ilova ichida ochiladi). */
const TELEGRAM = ['t.me', 'telegram.me', 'telegram.org', 'telegra.ph', 'telesco.pe', 'telegram.dog', 'fragment.com', 'tg.dev'];
/** Firibgarlar ko'p soxtalashtiradigan brendlar → ularning haqiqiy domenlari. */
const BRANDS: Record<string, string[]> = {
  telegram: TELEGRAM,
  whatsapp: ['whatsapp.com', 'whatsapp.net', 'wa.me'],
  instagram: ['instagram.com', 'cdninstagram.com'],
  facebook: ['facebook.com', 'fb.com', 'fbcdn.net', 'fb.me'],
  google: ['google.com', 'google.ru', 'google.uz', 'google.co.uz', 'googleapis.com', 'googleusercontent.com', 'gstatic.com', 'goo.gl', 'g.co'],
  apple: ['apple.com', 'icloud.com', 'apple.co'],
  icloud: ['icloud.com'],
  paypal: ['paypal.com', 'paypal.me'],
  binance: ['binance.com'],
  payme: ['payme.uz', 'paycom.uz'],
  uzum: ['uzum.uz', 'uzumbank.uz', 'uzum.com'],
  humo: ['humo.uz', 'humocard.uz'],
  uzcard: ['uzcard.uz'],
  kapitalbank: ['kapitalbank.uz'],
  anorbank: ['anorbank.uz'],
  tbcbank: ['tbcbank.uz', 'tbcbank.com.ge'],
  hamkorbank: ['hamkorbank.uz'],
  steamcommunity: ['steamcommunity.com'],
  steampowered: ['steampowered.com'],
  gosuslugi: ['gosuslugi.ru'],
  sberbank: ['sberbank.ru', 'sber.ru'],
  tinkoff: ['tinkoff.ru', 'tbank.ru']
};
/** Qayerga olib borishini yashiradigan qisqartirgichlar. */
const SHORTENERS = ['bit.ly', 'bitly.com', 'tinyurl.com', 'cutt.ly', 'is.gd', 'v.gd', 'goo.gl', 'ow.ly', 'rebrand.ly', 'shorturl.at', 'rb.gy',
  'clck.ru', 'tiny.cc', 's.id', 'u.to', 'vk.cc', 'qps.ru', 't.ly', 'shorte.st', 'adf.ly', 'bl.ink', 'lnkd.in', 'buff.ly', 'tiny.one', 'urlz.fr',
  'surl.li', 'gg.gg', 'linktr.ee', 'cli.re', 'did.li', 'inlnk.ru', 'tinu.be', 'short.gy', 'x.gd', 'l.linklyhq.com', 'click.ru'];
/** Bepul va arzon, firibgarlar sevadigan zonalar. */
const SUSPECT_TLD = new Set(['zip', 'mov', 'tk', 'ml', 'ga', 'cf', 'gq', 'top', 'xyz', 'click', 'work', 'loan', 'icu', 'cam', 'cyou', 'sbs',
  'bond', 'buzz', 'rest', 'country', 'kim', 'men', 'gdn', 'mom', 'lol', 'quest', 'cfd', 'monster', 'beauty', 'hair', 'skin', 'makeup', 'boats']);
/** Ikki darajali zonalar (domen egasini to'g'ri ajratish uchun). */
const SLD = new Set(['co.uk', 'org.uk', 'com.uz', 'co.uz', 'org.uz', 'net.uz', 'gov.uz', 'com.ru', 'org.ru', 'com.tr', 'com.br', 'com.au',
  'co.jp', 'com.ge', 'com.kz', 'com.ua', 'co.in', 'com.cn']);
const SCAM_WORDS = /(login|signin|verify|verif|secure|account|wallet|gift|bonus|free|premium|stars|airdrop|claim|prize|support|unlock|recover|auth|password|parol|sovg|yutuq)/i;

const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/;
const isIp = (h: string) => IPV4.test(h) || h.startsWith('[');

/** Domen egasi: `login.telegram.org.evil.ru` → `evil.ru`. */
export function registered(host: string): string {
  const p = host.toLowerCase().replace(/\.$/, '').split('.');
  if(p.length <= 2 || isIp(host)) return p.join('.');
  const two = p.slice(-2).join('.');
  return SLD.has(two) ? p.slice(-3).join('.') : two;
}
const under = (host: string, list: string[]) => list.some((d) => host === d || host.endsWith('.' + d));

/** O'xshash harflarni bir xil qiladi: «te1egrarn» → «telegram». */
export function skeleton(s: string): string {
  return s.toLowerCase()
    .replace(/[0]/g, 'o').replace(/[1!|]/g, 'l').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5/g, 's').replace(/7/g, 't').replace(/8/g, 'b').replace(/@/g, 'a')
    .replace(/rn/g, 'm').replace(/vv/g, 'w').replace(/cl/g, 'd').replace(/q/g, 'g').replace(/i/g, 'l')
    .replace(/(.)\1+/g, '$1');
}
const BRAND_SK = Object.keys(BRANDS).map((b) => [b, skeleton(b)] as const);

/** Domen qaysi brendga o'xshatilgan (haqiqiysi bo'lmasa). */
export function spoofedBrand(host: string): string | undefined {
  const tokens = host.toLowerCase().split(/[.\-_]/).filter(Boolean);
  for(const [brand, sk] of BRAND_SK) {
    if(under(host, BRANDS[brand])) continue;
    for(const t of tokens) {
      const ts = skeleton(t);
      if(ts === sk || (sk.length >= 7 && ts.includes(sk))) return brand;
    }
  }
  // «t-me.site», «tme.xyz», «t.me.login.ru»: Telegram qisqa manzilini soxtalashtirish
  if(!under(host, TELEGRAM) && (/(^|\.)t[-_.]?me(\.|$)/.test(host.toLowerCase()))) return 'telegram';
  return undefined;
}

/** Havola matnidagi domen (masalan «telegram.org» deb yozilgan, ichida boshqa manzil). */
function textHost(text?: string): string | undefined {
  const m = /^\s*(?:https?:\/\/)?((?:[a-z0-9-]+\.)+[a-z]{2,})(?:[/:?#]\S*)?\s*$/i.exec(text || '');
  return m ? m[1].toLowerCase() : undefined;
}

const OK = (host = ''): Verdict => ({level: 'ok', kind: 'suspect', host, reasons: []});

/** Havolani tekshiradi. `text` — chatdagi ko'rinadigan yozuvi (yashirin havolani aniqlash uchun). `self` — Toza'ning o'z manzili. */
export function analyzeUrl(href: string, text?: string, self?: string): Verdict {
  const raw = String(href || '').trim();
  if(/^\s*(javascript|vbscript|data|file):/i.test(raw)) return {level: 'block', kind: 'phish', host: raw.slice(0, 40), reasons: ['Havola ichida dastur buyrug\'i yashiringan']};
  let u: URL;
  try { u = new URL(raw); } catch{ return OK(); }
  if(u.protocol === 'intent:') return {level: 'block', kind: 'phish', host: u.hostname, reasons: ['Havola telefoningizda ilova ishga tushirishga urinadi']};
  if(u.protocol !== 'http:' && u.protocol !== 'https:') return OK();
  const host = u.hostname.toLowerCase().replace(/\.$/, '');
  if(self && host === self.toLowerCase()) return OK(host);

  const block: string[] = [], warn: string[] = [];
  let kind: Kind = 'suspect';
  if(u.username || u.password) block.push(`Manzil aldov uchun «${u.username}@» bilan boshlangan: aslida ${host} ochiladi`);

  const brand = spoofedBrand(host);
  if(brand) block.push(`${brand[0].toUpperCase() + brand.slice(1)} nomiga o'xshatilgan soxta sayt (haqiqiysi emas)`);

  const labels = host.split('.');
  const tld = labels[labels.length - 1];
  if(labels.slice(0, -1).some((l) => l.startsWith('xn--'))) {
    if(!tld.startsWith('xn--')) block.push('Manzilda lotin harfiga o\'xshash boshqa alifbo harflari bor: soxta sayt belgisi');
    else warn.push('Manzil boshqa alifboda yozilgan');
  }

  if(!under(host, TELEGRAM) || block.length) {
    const th = textHost(text);
    if(th && registered(th) !== registered(host) && !under(host, [th])) {
      const real = Object.values(BRANDS).some((l) => under(th, l));
      (real ? block : warn).push(`Havolada «${th}» yozilgan, lekin aslida ${host} ochiladi`);
      kind = 'hidden';
    }
    if(under(host, SHORTENERS)) { warn.push('Qisqartirilgan havola: qaysi saytga olib borishi yashirin'); kind = 'hidden'; }
    if(isIp(host)) warn.push('Sayt nomi yo\'q, faqat raqamli manzil (IP)');
    if(SUSPECT_TLD.has(tld)) warn.push(`.${tld} — firibgarlar ko'p ishlatadigan zona`);
    if(u.protocol === 'http:' && SCAM_WORDS.test(u.hostname + u.pathname)) warn.push('Shifrlanmagan (http) sahifa parol yoki ma\'lumot so\'rashi mumkin');
    const f = checkFile(decodeURIComponent(u.pathname));
    if(f.danger) { warn.push(f.app ? 'Havola ilova (APK) faylini yuklab beradi' : `Havola .${f.ext} dastur faylini yuklab beradi`); kind = 'file'; }
  }

  if(block.length) return {level: 'block', kind: 'phish', host, reasons: [...block, ...warn]};
  if(warn.length) return {level: 'warn', kind, host, reasons: warn};
  return OK(host);
}
