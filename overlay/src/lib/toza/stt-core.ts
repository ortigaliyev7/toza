// Ovozni matnga aylantirish: sof mantiq (brauzersiz sinovdan o'tkaziladi, tests/stt.test.mjs).
// Sozlamalar, tillar, modellar, Telegram'ning bepul urinishlar hisobi, natijalar keshi va matnni tozalash.

export type SttLang = 'auto' | 'uz' | 'ru' | 'en' | 'tr' | 'kk' | 'tg' | 'ky';
export type SttEngine = 'auto' | 'telegram' | 'device';
export type SttModel = 'base' | 'small';
export type SttPrefs = {
  /** Kelgan ovozli xabarni qaysi yo'l bilan matnga aylantirish. */
  engine: SttEngine;
  /** Ovoz tili (Avtomatik aniqlash yoki aniq til: aniq til tanlansa xato kamayadi). */
  lang: SttLang;
  /** Qurilmadagi model. */
  model: SttModel;
  /** Yozib olish paytida matnga aylantirish (Diktovka). */
  live: boolean;
  /** Xabar yozish maydonidagi «Diktovka» tugmasi. */
  button: boolean;
};
export const STT_DEFAULTS: SttPrefs = {engine: 'auto', lang: 'uz', model: 'base', live: true, button: true};

export const LANGS: {id: SttLang; name: string; whisper: string | null; speech: string}[] = [
  {id: 'auto', name: 'Avtomatik aniqlash', whisper: null, speech: ''},
  {id: 'uz', name: 'O\'zbekcha', whisper: 'uzbek', speech: 'uz-UZ'},
  {id: 'ru', name: 'Ruscha', whisper: 'russian', speech: 'ru-RU'},
  {id: 'en', name: 'Inglizcha', whisper: 'english', speech: 'en-US'},
  {id: 'tr', name: 'Turkcha', whisper: 'turkish', speech: 'tr-TR'},
  {id: 'kk', name: 'Qozoqcha', whisper: 'kazakh', speech: 'kk-KZ'},
  {id: 'tg', name: 'Tojikcha', whisper: 'tajik', speech: 'tg-TJ'},
  {id: 'ky', name: 'Qirg\'izcha', whisper: 'kyrgyz', speech: 'ky-KG'}
];

export const MODELS: {id: SttModel; repo: string; name: string; size: string; note: string}[] = [
  {id: 'base', repo: 'onnx-community/whisper-base', name: 'Tez', size: '≈ 80 MB', note: 'Har qanday telefonda tez ishlaydi.'},
  {id: 'small', repo: 'onnx-community/whisper-small', name: 'Aniqroq', size: '≈ 250 MB', note: 'Sekinroq, lekin o\'zbekcha va ruschada xatosi kamroq.'}
];

export function normPrefs(raw: unknown): SttPrefs {
  const p: any = raw && typeof raw === 'object' ? raw : {};
  const pick = <T>(v: unknown, ok: readonly T[], d: T): T => (ok as readonly unknown[]).includes(v) ? v as T : d;
  return {
    engine: pick(p.engine, ['auto', 'telegram', 'device'] as const, STT_DEFAULTS.engine),
    lang: pick(p.lang, LANGS.map((l) => l.id), STT_DEFAULTS.lang),
    model: pick(p.model, MODELS.map((m) => m.id), STT_DEFAULTS.model),
    live: typeof p.live === 'boolean' ? p.live : STT_DEFAULTS.live,
    button: typeof p.button === 'boolean' ? p.button : STT_DEFAULTS.button
  };
}

/**
 * Brauzerdagi nutqni tanish (Diktovka) uchun til kodi. «Avtomatik» bo'lsa — interfeys tilidan, u ham
 * ro'yxatda bo'lmasa o'zbekcha (Toza foydalanuvchilarining asosiy tili).
 */
export function speechLang(lang: SttLang, navLang = ''): string {
  if(lang !== 'auto') return LANGS.find((l) => l.id === lang)!.speech;
  const two = navLang.slice(0, 2).toLowerCase();
  return LANGS.find((l) => l.id === two && l.id !== 'auto')?.speech || 'uz-UZ';
}
export const whisperLang = (lang: SttLang) => LANGS.find((l) => l.id === lang)?.whisper ?? null;

/** Telegram'ning bepul urinishlari (Premium'siz haftasiga bir nechta). */
export type Trial = {left: number; until: number};
/** Server javobidan bepul urinishlar qoldig'ini oladi (Premium bo'lsa undefined). */
export function trialFrom(res: any): Trial | undefined {
  if(!res || typeof res.trial_remains_num !== 'number') return undefined;
  return {left: res.trial_remains_num, until: Number(res.trial_remains_until_date) || 0};
}
/** Telegram'dan so'rash mantiqiymi: Premium bo'lsa — ha; bepul urinishlar tugagan va hafta yangilanmagan bo'lsa — yo'q. */
export function telegramAllowed(premium: boolean, trial: Trial | undefined, nowSec: number): boolean {
  if(premium) return true;
  if(!trial) return true;                          // hali so'ralmagan: urinib ko'ramiz, server o'zi aytadi
  return trial.left > 0 || (trial.until > 0 && nowSec >= trial.until);
}
/** Telegram xatosi «Premium kerak / urinishlar tugadi» turidami (shunda qurilmadagi modelga o'tamiz). */
export const isQuotaError = (type: string) => /PREMIUM|TRIAL|LIMIT|QUOTA/i.test(type || '');

/**
 * Qaysi yo'l: 'telegram' (server), 'device' (shu qurilmada) yoki 'need-model' (modelni yuklab olish kerak).
 * `serverFailed` — Telegram allaqachon rad etgan bo'lsa.
 */
export function chooseEngine(o: {engine: SttEngine; premium: boolean; trial?: Trial; now: number; modelReady: boolean; serverFailed?: boolean}): 'telegram' | 'device' | 'need-model' {
  const device = o.modelReady ? 'device' : 'need-model';
  if(o.engine === 'device') return device;
  if(o.serverFailed) return o.engine === 'telegram' ? 'need-model' : device;
  if(o.engine === 'telegram') return 'telegram';
  return telegramAllowed(o.premium, o.trial, o.now) ? 'telegram' : device;
}

/** Whisper chiqargan matnni tozalash: takrorlar, «[Musiqa]» kabi belgilar, ortiqcha bo'shliqlar. */
export function cleanText(s: string): string {
  if(isHallucination(String(s || ''))) return '';
  let t = String(s || '')
    .replace(/\[(?:[^\]]{0,40})\]|\((?:music|музыка|musiqa|applause|аплодисменты)\)/gi, ' ')
    .replace(/[ \t ]+/g, ' ')
    .replace(/\s+([,.!?;:])/g, '$1')
    .trim();
  // Whisper ba'zan bir jumlani ketma-ket qaytaradi: «Salom. Salom. Salom.» → «Salom.»
  const parts = t.split(/(?<=[.!?…])\s+/);
  const out: string[] = [];
  for(const p of parts) if(!out.length || out[out.length - 1].toLowerCase() !== p.toLowerCase()) out.push(p);
  t = out.join(' ');
  // bir so'zning 4 martadan ko'p takrori (sukutda «va va va va...»)
  t = t.replace(/(?<![\p{L}'ʻʼ])([\p{L}'ʻʼ]+)(?:[\s,]+\1(?![\p{L}'ʻʼ])){3,}/giu, '$1');
  return t;
}

/** Diktovka: tayyor (final) bo'laklarni qo'shib boradi, oraliq matnni alohida qaytaradi. */
export function joinSpeech(finals: string[], interim: string): {text: string; interim: string} {
  const text = finals.map((s) => s.trim()).filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
  return {text, interim: interim.trim()};
}
/** Diktovka matnini jumla boshida katta harf bilan, oxirida nuqtasiz qoldiradi (foydalanuvchi o'zi qo'yadi). */
export function capitalize(s: string): string {
  const t = s.trim();
  return t ? t[0].toLocaleUpperCase() + t.slice(1) : t;
}

/** Kichik LRU kesh (matnlar uchun, localStorage'ga JSON bo'lib tushadi). */
export class TextCache {
  private map: Map<string, string>;
  private max: number;
  constructor(entries: [string, string][] = [], max = 300) { this.max = max; this.map = new Map(entries.slice(-max)); }
  get(k: string) {
    const v = this.map.get(k);
    if(v !== undefined) { this.map.delete(k); this.map.set(k, v); }
    return v;
  }
  set(k: string, v: string) {
    this.map.delete(k); this.map.set(k, v);
    while(this.map.size > this.max) this.map.delete(this.map.keys().next().value as string);
  }
  toJSON(): [string, string][] { return [...this.map.entries()]; }
}

/** Ovoz balandligi (0..1) — yozish animatsiyasi uchun: RMS → yumshatilgan, sezgir shkala. */
export function levelFrom(samples: ArrayLike<number>, prev = 0): number {
  let sum = 0;
  for(let i = 0; i < samples.length; i++) { const v = (samples[i] - 128) / 128; sum += v * v; }
  const rms = Math.sqrt(sum / Math.max(1, samples.length));
  const target = Math.min(1, Math.pow(rms * 4, 0.7));
  return prev + (target - prev) * (target > prev ? 0.5 : 0.15);   // tez ko'tariladi, sekin tushadi
}

/** Oddiy chiziqli qayta namunalash (masalan 48 kHz → 16 kHz) — jonli matn uchun yetarli. */
export function resample(input: Float32Array, from: number, to = 16000): Float32Array {
  if(from === to) return input.slice();
  const n = Math.max(1, Math.floor(input.length * to / from)), out = new Float32Array(n), k = from / to;
  for(let i = 0; i < n; i++) {
    const x = i * k, j = Math.floor(x), f = x - j;
    out[i] = (input[j] ?? 0) * (1 - f) + (input[j + 1] ?? input[j] ?? 0) * f;
  }
  return out;
}
/** O'rtacha ovoz kuchi (RMS): jimlikda Whisper'ga yubormaslik uchun (u jimlikda «Субтитры…» kabi matn o'ylab topadi). */
export function rms(pcm: Float32Array): number {
  let s = 0; for(let i = 0; i < pcm.length; i++) s += pcm[i] * pcm[i];
  return Math.sqrt(s / Math.max(1, pcm.length));
}
/** Whisper jimlikda yoki shovqinda o'ylab topadigan tayyor iboralar. */
const HALLU = /^(?:продолжение следует|субтитры (?:сделал|создавал|подготовил)[^.]*|редактор субтитров[^.]*|спасибо за просмотр|thank you(?: for watching)?|thanks for watching|subtitles by[^.]*|you|ok|\.+|…)[.!…]*$/i;
export const isHallucination = (t: string) => HALLU.test(t.trim());
