// Aloqa va qo'ng'iroq yordamchilarining toza mantig'i (DOM'siz): sifat darajasi, video cheklovi, ovozga o'tish qarori,
// sekin internetni aniqlash, sozlamalar zaxira fayli. Testlar: tests/net.test.mjs.

export type Tier = 'good' | 'ok' | 'weak' | 'bad';
export type Sample = {kbps?: number; loss?: number; rtt?: number};

export const TIER_LABEL: Record<Tier, string> = {good: 'A\'lo', ok: 'Yaxshi', weak: 'Zaif', bad: 'Juda zaif'};

/** Bir soniyalik o'lchovdan aloqa darajasi. kbps: chiquvchi kanal bahosi, loss: yo'qolgan paketlar %, rtt: ms.
 *  Brauzer biror qiymatni bermasa (Firefox kbps bermaydi) — qolganlari bo'yicha. */
export function tierOf(s: Sample): Tier {
  const k = s.kbps, l = s.loss ?? 0, r = s.rtt ?? 0;
  if((k !== undefined && k < 120) || l >= 15 || r >= 800) return 'bad';
  if((k !== undefined && k < 280) || l >= 6 || r >= 400) return 'weak';
  if((k !== undefined && k < 600) || l >= 2 || r >= 200) return 'ok';
  return 'good';
}

/** Kanal bahosi (availableOutgoingBitrate) faqat kanal to'lganda haqiqiy chegarani ko'rsatadi: brauzer uni yuborilayotgan
 *  hajmdan ko'p oshirmaydi. O'z videomiz yuborilmayotgan bo'lsa (faqat ovoz ~30 kbit/s) yoki baho biz qo'ygan cheklovga yetib
 *  turgan bo'lsa, past son «aloqa zaif» degani emas — hisobga olmaymiz (aks holda sifat pastda qolib ketadi). */
export function usableKbps(kbps: number | undefined, sendingVideo: boolean, capBps?: number): number | undefined {
  if(kbps === undefined || !sendingVideo) return undefined;
  if(capBps && kbps >= capBps / 1000 * 0.9) return undefined;
  return kbps;
}

/** Video cheklovi uchun daraja: kechikish (rtt) o'zi sifatni pasaytirishga sabab emas (uzoq server), faqat juda katta bo'lsa. */
export function videoTier(s: Sample): Tier {
  return tierOf({...s, rtt: (s.rtt ?? 0) >= 800 ? 400 : 0});
}

export type VideoCap = {maxBitrate: number; scaleResolutionDownBy: number; maxFramerate: number} | null;
/** Aloqa darajasiga qarab o'z videomiz cheklovi (null — cheklovsiz, Telegram'ning o'zi boshqaradi). */
export function videoCap(t: Tier): VideoCap {
  if(t === 'ok') return {maxBitrate: 600000, scaleResolutionDownBy: 1.5, maxFramerate: 24};
  if(t === 'weak') return {maxBitrate: 280000, scaleResolutionDownBy: 2, maxFramerate: 15};
  if(t === 'bad') return {maxBitrate: 120000, scaleResolutionDownBy: 3, maxFramerate: 10};
  return null;
}

/** Darajani bir zumda sakratmaslik: pasayish 3 soniya ketma-ket bo'lsa darrov, ko'tarilish har 6 soniyada bir pog'ona
 *  (birdan eng yuqoriga chiqsa, zaif aloqada sifat yana tushib, video «nafas olib» turadi). */
export class TierSmoother {
  public tier: Tier = 'good';
  private cand: Tier = 'good';
  private n = 0;
  private down: number;
  private up: number;
  constructor(down = 3, up = 6) { this.down = down; this.up = up; }
  push(t: Tier): Tier {
    if(t === this.tier) { this.cand = t; this.n = 0; return this.tier; }
    const order: Tier[] = ['good', 'ok', 'weak', 'bad'];
    const now = order.indexOf(this.tier), to = order.indexOf(t);
    // yo'nalish o'zgarsa qaytadan sanaymiz; bir yo'nalishda darajalar almashsa — eng ehtiyotkori (hozirgisiga yaqini)
    const was = order.indexOf(this.cand);
    if((was > now) !== (to > now) || this.cand === this.tier) { this.cand = t; this.n = 0; } else if(Math.abs(to - now) < Math.abs(was - now)) this.cand = t;
    this.n++;
    if(to > now) { if(this.n >= this.down) { this.tier = this.cand; this.n = 0; } } else if(this.n >= this.up) { this.tier = order[now - 1]; this.n = 0; }
    return this.tier;
  }
}

export type FallbackAction = 'toAudio' | 'backToVideo' | null;
/** Video qotsa ovozga o'tish: «juda zaif» aloqa yoki qotgan video 6 soniya davom etsa — o'z videomizni o'chiramiz.
 *  O'zimiz o'chirgan bo'lsak va aloqa 20 soniya yaxshi tursa — qaytarishni taklif qilamiz (o'zi yoqmaydi: kamera kutilmaganda yonmasin). */
export class FallbackTracker {
  public autoOff = false;
  private bad = 0;
  private good = 0;
  private badSec: number;
  private goodSec: number;
  constructor(badSec = 6, goodSec = 20) { this.badSec = badSec; this.goodSec = goodSec; }
  push(t: Tier, frozen: boolean, videoOn: boolean): FallbackAction {
    // aloqa a'lo, lekin kelayotgan video qotgan: muammo suhbatdoshda (ilovasi orqa fonda) — o'z kameramizni o'chirmaymiz
    const isBad = t === 'bad' || (frozen && t !== 'good');
    this.bad = isBad ? this.bad + 1 : 0;
    this.good = (t === 'good' || t === 'ok') && !frozen ? this.good + 1 : 0;
    if(videoOn && this.bad >= this.badSec) { this.bad = 0; this.autoOff = true; return 'toAudio'; }
    if(!videoOn && this.autoOff && this.good >= this.goodSec) { this.autoOff = false; this.good = 0; return 'backToVideo'; }
    if(videoOn) this.autoOff = false;
    return null;
  }
}

/** Kelayotgan video qotganini aniqlash: dekodlangan kadrlar soni 4 soniya o'smasa. */
export class FreezeDetector {
  private last = -1;
  private still = 0;
  push(framesDecoded: number | undefined, remoteVideoOn: boolean): boolean {
    if(!remoteVideoOn || framesDecoded === undefined) { this.last = -1; this.still = 0; return false; }
    if(framesDecoded === this.last) this.still++; else this.still = 0;
    this.last = framesDecoded;
    return this.still >= 4;
  }
}

/** Brauzer «internet sekin» deyaptimi (navigator.connection). */
export function looksSlow(c: {effectiveType?: string; saveData?: boolean; downlink?: number} | undefined): boolean {
  if(!c) return false;
  if(c.saveData) return true;
  if(c.effectiveType === 'slow-2g' || c.effectiveType === '2g') return true;
  return typeof c.downlink === 'number' && c.downlink > 0 && c.downlink < 0.4;
}

// ---------------------------------------------------------------- sozlamalar zaxira fayli
/** Faylga kirmaydiganlar: zaxira kodi va obuna/qurilma tokenlari (boshqa qurilmada ishlamaydi yoki xavfli), vaqtinchalik holatlar. */
const SKIP = /^toza_(code|on|paid|biz_|sharpa|seen|gaps|build_seen|update_from|opened|player_pos|hidden_fails|lock|slow_prev|backup_at|bridge|relays|route_)/;
export const backupKey = (k: string) => k.startsWith('toza_') && !SKIP.test(k);

export type BackupFile = {t: 'toza-backup'; v: 1; at: number; keys?: Record<string, string>; enc?: {salt: string; iv: string; data: string}};

const b64 = (u: Uint8Array) => { let s = ''; u.forEach((x) => (s += String.fromCharCode(x))); return btoa(s); };
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function passKey(pass: string, salt: Uint8Array) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations: 200000}, base, {name: 'AES-GCM', length: 256}, false, ['encrypt', 'decrypt']);
}

export async function packBackup(keys: Record<string, string>, pass = '', now = Date.now()): Promise<BackupFile> {
  const clean: Record<string, string> = {};
  for(const k of Object.keys(keys)) if(backupKey(k) && typeof keys[k] === 'string') clean[k] = keys[k];
  if(!pass) return {t: 'toza-backup', v: 1, at: now, keys: clean};
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv}, await passKey(pass, salt), new TextEncoder().encode(JSON.stringify(clean))));
  return {t: 'toza-backup', v: 1, at: now, enc: {salt: b64(salt), iv: b64(iv), data: b64(data)}};
}

export class BackupError extends Error {}
/** Fayldan kalitlarni oladi. Xatolar: 'format' (Toza fayli emas), 'pass' (parol kerak yoki noto'g'ri). */
export async function unpackBackup(raw: string, pass = ''): Promise<Record<string, string>> {
  let f: BackupFile;
  try { f = JSON.parse(raw); } catch{ throw new BackupError('format'); }
  if(!f || f.t !== 'toza-backup' || f.v !== 1) throw new BackupError('format');
  let keys: Record<string, string>;
  if(f.enc) {
    if(!pass) throw new BackupError('pass');
    try {
      const plain = await crypto.subtle.decrypt({name: 'AES-GCM', iv: unb64(f.enc.iv)}, await passKey(pass, unb64(f.enc.salt)), unb64(f.enc.data));
      keys = JSON.parse(new TextDecoder().decode(plain));
    } catch{ throw new BackupError('pass'); }
  } else keys = f.keys || {};
  const out: Record<string, string> = {};
  for(const k of Object.keys(keys)) if(backupKey(k) && typeof keys[k] === 'string') out[k] = keys[k];
  return out;
}

// ---------------------------------------------------------------- avtomatik ko'prik (route.ts)
/** Rossiya vaqt zonalari: telefon soati shu zonada bo'lsa, Telegram sekinlashtirilgan tarmoq deb hisoblaymiz. */
const RU_TZ = new Set(['Europe/Moscow', 'Europe/Kaliningrad', 'Europe/Samara', 'Europe/Volgograd', 'Europe/Kirov', 'Europe/Astrakhan',
  'Europe/Saratov', 'Europe/Ulyanovsk', 'Europe/Simferopol', 'Asia/Yekaterinburg', 'Asia/Omsk', 'Asia/Novosibirsk', 'Asia/Barnaul',
  'Asia/Tomsk', 'Asia/Novokuznetsk', 'Asia/Krasnoyarsk', 'Asia/Irkutsk', 'Asia/Chita', 'Asia/Yakutsk', 'Asia/Khandyga',
  'Asia/Vladivostok', 'Asia/Ust-Nera', 'Asia/Magadan', 'Asia/Sakhalin', 'Asia/Srednekolymsk', 'Asia/Kamchatka', 'Asia/Anadyr', 'W-SU']);
export const isRuZone = (tz: string | undefined) => !!tz && RU_TZ.has(tz);

/** Ko'prik manzili: 'relay.example.com', 'https://relay.example.com/', 'wss://1-2-3-4.sslip.io:8443' -> 'wss://host[:port]'. Yaroqsiz -> ''. */
export function relayOrigin(s: unknown): string {
  if(typeof s !== 'string') return '';
  const m = s.trim().toLowerCase().replace(/^(wss|https):\/\//, '').replace(/\/+$/, '').match(/^([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+)(:\d{1,5})?$/);
  return m ? 'wss://' + m[1] + (m[2] || '') : '';
}

/** /toza-relays.json ({"relays": [...]}) yoki oddiy ro'yxat. Takrorlar, o'zimizning server va yaroqsizlar tashlanadi, ko'pi bilan 8 ta. */
export function parseRelays(raw: unknown, selfHost = ''): string[] {
  let v: any = raw;
  if(typeof v === 'string') { try { v = JSON.parse(v); } catch{ v = v.split(/[\s,]+/); } }
  const list: unknown[] = Array.isArray(v) ? v : Array.isArray(v?.relays) ? v.relays : [];
  const self = selfHost ? 'wss://' + selfHost.toLowerCase() : '';
  const out: string[] = [];
  for(const x of list) { const o = relayOrigin(x); if(o && o !== self && !out.includes(o)) out.push(o); }
  return out.slice(0, 8);
}

export type NetMode = 'auto' | 'bridge' | 'direct';
/** Sinov natijasi: ms (ulanish ochildi) yoki -1 (ochilmadi). url: ko'prik ('1' — Toza serveri, 'wss://…' — zaxira). */
export type RouteProbe = {url: string; ms: number};
export type RouteInput = {mode: NetMode; current: string; ru: boolean; direct: number; relays: RouteProbe[]; onlyIfBroken?: boolean};

/** Qaysi yo'l bilan ulanish kerak: '' — to'g'ridan Telegram'ga, aks holda ko'prik. Hech narsa ishlamasa — o'zgartirmaymiz (internet yo'q). */
export function pickRoute(i: RouteInput): string {
  if(i.mode === 'direct') return '';
  const ok = i.relays.filter((r) => r.ms >= 0).sort((a, b) => a.ms - b.ms);
  const cur = i.current ? i.relays.find((r) => r.url === i.current) : undefined;
  const curMs = i.current ? (cur ? cur.ms : -1) : i.direct;
  if(i.onlyIfBroken && curMs >= 0 && (i.mode !== 'bridge' || i.current)) return i.current;
  const best = ok[0];
  // ko'prik ishlayotgan bo'lsa va eng yaxshisidan juda sekin bo'lmasa — qoldiramiz (behuda qayta yuklanmasin)
  const keepRelay = () => i.current && curMs >= 0 && (!best || curMs <= best.ms * 1.5 + 150);
  if(i.mode === 'bridge') return keepRelay() ? i.current : best ? best.url : i.current;
  // avtomatik
  if(i.direct >= 0 && !i.ru) {
    // Telegram ochiq: to'g'ridan. Faqat to'g'ridan juda sekin, ko'prik esa ancha tez bo'lsa — ko'prik
    const slowDirect = i.direct > 2500 && best && best.ms * 2 < i.direct;
    if(!slowDirect) return '';
    return keepRelay() ? i.current : best.url;
  }
  // Rossiya (sekinlashtirilgan) yoki to'g'ridan ochilmaydi: ko'prik
  if(keepRelay()) return i.current;
  if(best) return best.url;
  return i.direct >= 0 ? '' : i.current;
}

/** Bir nechta sinovdan natija yig'ish: birinchisi ochilgach yana `grace` ms kutamiz, ulgurmaganlari -1. Hech biri ochilmasa — hammasi tugaguncha.
 *  (Oldin eng sekini kutilardi: Telegram to'silgan tarmoqda har ochilishda 6 soniya behuda ketardi.) */
export function gather(probes: Promise<number>[], grace: number): Promise<number[]> {
  return new Promise((resolve) => {
    const out: number[] = probes.map(() => -1);
    let left = probes.length, fin = false, timer: ReturnType<typeof setTimeout> | undefined;
    const done = () => { if(fin) return; fin = true; clearTimeout(timer); resolve(out.slice()); };
    if(!left) { done(); return; }
    probes.forEach((p, i) => p.catch(() => -1).then((ms) => {
      if(fin) return;
      out[i] = ms;
      if(!--left) done(); else if(ms >= 0 && !timer) timer = setTimeout(done, grace);
    }));
  });
}

/** Yaqinda ishlamay qolgan yo'llar ({yo'l: qachongacha}): muddati o'tganlari tashlanadi. */
export function parseBad(raw: string | null, now: number): Record<string, number> {
  const out: Record<string, number> = {};
  try { const v = JSON.parse(raw || '{}'); for(const k of Object.keys(v || {})) if(typeof v[k] === 'number' && v[k] > now) out[k] = v[k]; } catch{ /* buzilgan */ }
  return out;
}

/** Ulanish «ochiq», lekin ishlamayaptimi: 12 soniya ulana olmasa yoki bir daqiqada 4 marta uzilsa — yo'l ishlamayapti
 *  (ba'zi provayderlar ulanishni ochib berib, bir necha kilobaytdan keyin muzlatadi: sinov buni ko'rmaydi).
 *  Internet yo'q yoki ilova orqa fonda bo'lsa hisoblanmaydi. */
export class RouteWatch {
  private downAt = 0;
  private up = false;
  private drops: number[] = [];
  private downMs: number;
  private maxDrops: number;
  constructor(downMs = 12000, maxDrops = 4) { this.downMs = downMs; this.maxDrops = maxDrops; }
  push(now: number, connected: boolean, active: boolean): boolean {
    if(!active) { this.downAt = 0; this.up = false; this.drops = []; return false; }
    if(connected) { this.up = true; this.downAt = 0; return false; }
    if(this.up) { this.up = false; this.drops.push(now); }
    this.downAt ||= now;
    this.drops = this.drops.filter((t) => now - t < 60000);
    if(now - this.downAt < this.downMs && this.drops.length < this.maxDrops) return false;
    this.downAt = 0; this.drops = [];
    return true;
  }
}

export type TurnServer = {urls: string[]; username: string; credential: string; exp: number};
/** Ko'prik serverining /turn.json javobi (relay/install.sh): vaqtinchalik login bilan qo'ng'iroq serveri. Faqat shu ko'prikning o'z manzili qabul qilinadi. */
export function parseTurn(raw: unknown, host: string, now: number): TurnServer | null {
  let v: any = raw;
  if(typeof v === 'string') try { v = JSON.parse(v); } catch{ return null; }
  if(!v || typeof v.username !== 'string' || typeof v.credential !== 'string' || typeof v.exp !== 'number' || v.exp * 1000 <= now) return null;
  const h = host.replace(/:\d+$/, '').toLowerCase();
  const urls = (Array.isArray(v.urls) ? v.urls : []).filter((u: unknown): u is string => {
    const m = typeof u === 'string' && u.match(/^turns?:([a-z0-9.-]+):\d{1,5}(\?transport=(udp|tcp))?$/i);
    return !!m && m[1].toLowerCase() === h;
  }).slice(0, 4);
  return urls.length ? {urls, username: v.username, credential: v.credential, exp: v.exp} : null;
}

// ---------------------------------------------------------------- qo'ng'iroqda «Toza rejimi» (calls.ts)
/** Toza rejimida o'z videomiz: o'lcham kichraymaydi (tasvir tiniq qoladi), aloqa zaiflashsa kadr tezligi va bitreyt kamayadi.
 *  Faqat «juda zaif» aloqada o'lcham biroz kichrayadi, aks holda video umuman qotib qoladi. */
export function sharpCap(t: Tier): NonNullable<VideoCap> {
  if(t === 'good') return {maxBitrate: 2500000, scaleResolutionDownBy: 1, maxFramerate: 30};
  if(t === 'ok') return {maxBitrate: 1200000, scaleResolutionDownBy: 1, maxFramerate: 24};
  if(t === 'weak') return {maxBitrate: 600000, scaleResolutionDownBy: 1, maxFramerate: 15};
  return {maxBitrate: 250000, scaleResolutionDownBy: 1.5, maxFramerate: 12};
}

/** Tiniqlashtirish filtri telefonni qiynamasin: kadrlar orasidagi vaqtlar o'rtachasi (median) 45 ms dan oshsa — yengil rejim. */
export function tooHeavy(frameGaps: number[]): boolean {
  if(frameGaps.length < 30) return false;
  const s = [...frameGaps].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)] > 45;
}
