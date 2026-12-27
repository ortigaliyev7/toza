// Tozachi (Toza Living Mascot System) — toza mantiq: tweb va DOM'ga bog'liq emas, node sinovlarida tekshiriladi.
// Bu yerda: ko'rinish sozlamalari va ularni qisqa kodga o'girish, holatlar jadvali, Event Manager (ustuvorlik, takrorni
// to'xtatish, navbat), bo'sh turgandagi mikroharakatlar rejissyori va ikki foydalanuvchi o'rtasidagi sinxronizatsiya protokoli.

// ---------------------------------------------------------------- ko'rinish (shaxsiy Tozachi)
export const BODY_COLORS = ['#FFFFFF', '#E8F7F3', '#E6F0FF', '#F1E9FF', '#FFE9F1', '#FFF1E3', '#FFF8D6', '#2B3446'] as const;
export const ACCENT_COLORS = ['#2DD4BF', '#3B82F6', '#8B5CF6', '#F472B6', '#FB923C', '#FACC15', '#0F2A4A', '#22C55E'] as const;
export const EYE_COLORS = ['#0F2A4A', '#3B2A1E', '#1D4ED8', '#047857', '#6D28D9'] as const;
export const SHAPES = ['drop', 'round', 'tall'] as const;
export const SIZES = ['s', 'm', 'l'] as const;
export const MARKS = ['star', 'heart', 'moon', 'none'] as const;
export const EYES = ['round', 'oval', 'big', 'calm'] as const;
export const MOUTHS = ['smile', 'grin', 'small'] as const;
export const MIMICS = ['soft', 'normal', 'strong'] as const;
export const HATS = ['none', 'cap', 'hat', 'beanie', 'crown', 'propeller', 'santa', 'doppi'] as const;
export const NECKS = ['bandana', 'scarf', 'bow', 'none'] as const;
export const OUTFITS = ['none', 'tee', 'hoodie'] as const;
export const EXTRAS = ['none', 'sparkle', 'flower', 'blush', 'snow', 'lantern', 'tulips'] as const;
export const CHARACTERS = ['cheerful', 'calm', 'active', 'serious', 'sleepy'] as const;

export type Shape = typeof SHAPES[number];
export type Size = typeof SIZES[number];
export type Look = {
  body: string; accent: string; shape: Shape; size: Size; mark: typeof MARKS[number];
  eyes: typeof EYES[number]; eyeColor: string; mouth: typeof MOUTHS[number]; mimic: typeof MIMICS[number];
  glasses: boolean; headphones: boolean; hat: typeof HATS[number]; neck: typeof NECKS[number]; outfit: typeof OUTFITS[number]; extra: typeof EXTRAS[number];
  character: typeof CHARACTERS[number];
};
export const DEFAULT_LOOK: Look = {
  body: '#FFFFFF', accent: '#2DD4BF', shape: 'drop', size: 'm', mark: 'star', eyes: 'oval', eyeColor: '#0F2A4A', mouth: 'smile', mimic: 'normal',
  glasses: false, headphones: false, hat: 'none', neck: 'bandana', outfit: 'none', extra: 'none', character: 'cheerful'
};

const pick = <T extends string>(list: readonly T[], v: unknown, d: T): T => (list as readonly string[]).includes(v as string) ? v as T : d;
const isHex = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);
/** Har qanday (foydalanuvchi yoki boshqa qurilmadan kelgan) qiymatdan xavfsiz ko'rinish: noma'lum kalitlar tashlanadi, ranglar faqat #RRGGBB. */
export function sanitizeLook(raw: any): Look {
  const r = raw && typeof raw === 'object' ? raw : {};
  const d = DEFAULT_LOOK;
  return {
    body: isHex(r.body) ? r.body.toUpperCase() : d.body, accent: isHex(r.accent) ? r.accent.toUpperCase() : d.accent,
    shape: pick(SHAPES, r.shape, d.shape), size: pick(SIZES, r.size, d.size), mark: pick(MARKS, r.mark, d.mark),
    eyes: pick(EYES, r.eyes, d.eyes), eyeColor: isHex(r.eyeColor) ? r.eyeColor.toUpperCase() : d.eyeColor,
    mouth: pick(MOUTHS, r.mouth, d.mouth), mimic: pick(MIMICS, r.mimic, d.mimic),
    glasses: r.glasses === true, headphones: r.headphones === true, hat: pick(HATS, r.hat, d.hat), neck: pick(NECKS, r.neck, d.neck),
    outfit: pick(OUTFITS, r.outfit, d.outfit), extra: pick(EXTRAS, r.extra, d.extra), character: pick(CHARACTERS, r.character, d.character)
  };
}

// Qisqa kod (sherikka yuboriladi, ~40 belgi): ranglar 6 belgili hex, qolganlari ro'yxatdagi tartib raqami.
const ENUMS: [keyof Look, readonly string[]][] = [['shape', SHAPES], ['size', SIZES], ['mark', MARKS], ['eyes', EYES], ['mouth', MOUTHS], ['mimic', MIMICS],
  ['hat', HATS], ['neck', NECKS], ['outfit', OUTFITS], ['extra', EXTRAS], ['character', CHARACTERS]];
export function encodeLook(l: Look): string {
  const s = sanitizeLook(l);
  const n = ENUMS.map(([k, list]) => list.indexOf(s[k] as string).toString(36)).join('');
  return `1${s.body.slice(1)}${s.accent.slice(1)}${s.eyeColor.slice(1)}${n}${(s.glasses ? 1 : 0) + (s.headphones ? 2 : 0)}`.toLowerCase();
}
export function decodeLook(code: unknown): Look | null {
  if(typeof code !== 'string' || code.length !== 1 + 18 + ENUMS.length + 1 || code[0] !== '1' || !/^[0-9a-z]+$/.test(code)) return null;
  const hex = (i: number) => '#' + code.slice(i, i + 6);
  const o: any = {body: hex(1), accent: hex(7), eyeColor: hex(13)};
  ENUMS.forEach(([k, list], i) => { o[k] = list[parseInt(code[19 + i], 36)]; });
  const f = parseInt(code[19 + ENUMS.length], 36);
  o.glasses = !!(f & 1); o.headphones = !!(f & 2);
  return sanitizeLook(o);
}

// ---------------------------------------------------------------- xulq sozlamalari
export type Behavior = {
  on: boolean; side: 'left' | 'right'; speed: number; intensity: 'low' | 'normal' | 'high'; motion: 'auto' | 'reduced';
  sync: boolean; autoReply: boolean; hiddenUntil: number; holidays: boolean;
  /** Tozachining ismi (foydalanuvchi qo'yadi). */
  name: string;
  /** Bo'sh turganda ekran bo'ylab o'zi sayr qiladi. */
  roam: boolean;
  /** Qachon ko'rinadi: `calm` — faqat kerak paytda (chatlar ro'yxati, sherikning Tozachisi kelganda), `always` — hamma ekranda. */
  where: 'calm' | 'always';
};
export const DEFAULT_NAME = 'Tozachi';
export const NAME_MAX = 16;
/** Ism: boshqaruv belgilari va HTML belgilarisiz, bo'shliqlar qisqartirilgan, ko'pi bilan 16 belgi. */
export function sanitizeName(v: unknown): string {
  if(typeof v !== 'string') return DEFAULT_NAME;
  const t = Array.from(v.replace(/[\u0000-\u001f\u007f-\u009f<>&"`\\]/g, '').replace(/\s+/g, ' ').trim()).slice(0, NAME_MAX).join('').trim();
  return t || DEFAULT_NAME;
}
export const DEFAULT_BEHAVIOR: Behavior = {on: true, side: 'left', speed: 1, intensity: 'normal', motion: 'auto', sync: true, autoReply: true, hiddenUntil: 0, holidays: true, name: DEFAULT_NAME, roam: false, where: 'calm'};
export function sanitizeBehavior(raw: any): Behavior {
  const r = raw && typeof raw === 'object' ? raw : {};
  const d = DEFAULT_BEHAVIOR;
  const sp = Number(r.speed);
  return {
    on: r.on !== false, side: r.side === 'right' ? 'right' : 'left', speed: sp >= 0.5 && sp <= 1.6 ? Math.round(sp * 100) / 100 : d.speed,
    intensity: r.intensity === 'low' || r.intensity === 'high' ? r.intensity : 'normal', motion: r.motion === 'reduced' ? 'reduced' : 'auto',
    sync: r.sync !== false, autoReply: r.autoReply !== false, hiddenUntil: Number(r.hiddenUntil) > 0 ? Number(r.hiddenUntil) : 0, holidays: r.holidays !== false,
    name: sanitizeName(r.name), where: r.where === 'always' ? 'always' : 'calm',
    // eski sozlamada (`where` yo'q) sayr o'zi yoqilgan edi va xalaqit berardi: endi faqat foydalanuvchi yoqsa ishlaydi
    roam: r.where !== undefined && r.roam === true
  };
}
export type MascotPrefs = {look: Look; behavior: Behavior; u: number; img: string};
/** Foydalanuvchi yuklagan rasm (data URL). Faqat rasm turlari va o'lcham chegarasi ichida; boshqa hammasi bo'sh satr. */
export const MAX_IMG = 160_000;
export function sanitizeImg(v: unknown): string {
  return typeof v === 'string' && v.length <= MAX_IMG && /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(v) ? v : '';
}
export function sanitizePrefs(raw: any): MascotPrefs {
  return {look: sanitizeLook(raw?.look), behavior: sanitizeBehavior(raw?.behavior), u: Number(raw?.u) > 0 ? Number(raw.u) : 0, img: sanitizeImg(raw?.img)};
}
/** Ikki qurilmadagi sozlamalardan yangisi yutadi (u — oxirgi o'zgarish vaqti, ms). Yashirish vaqti qurilmaga tegishli: ko'chirilmaydi. */
export function mergePrefs(local: MascotPrefs, remote: MascotPrefs): MascotPrefs {
  if(remote.u <= local.u) return local;
  return {...remote, behavior: {...remote.behavior, hiddenUntil: local.behavior.hiddenUntil}};
}

// ---------------------------------------------------------------- hissiyotlar va holatlar
export const EMOTIONS = ['happy', 'excited', 'sad', 'surprised', 'curious', 'thinking', 'waiting', 'love', 'sleepy', 'confused', 'angry'] as const;
export type Emotion = typeof EMOTIONS[number];
export const EMOTION_LABEL: Record<Emotion, string> = {
  happy: 'Xursand', excited: 'Hayajonda', sad: 'Xafa', surprised: 'Hayron', curious: 'Qiziqqan', thinking: 'O\'ylanyapti',
  waiting: 'Kutyapti', love: 'Sevgi', sleepy: 'Uyquchan', confused: 'Tushunmadi', angry: 'Jahli chiqqan'
};
export const EMOTION_ICON: Record<Emotion, string> = {
  happy: '😊', excited: '🤩', sad: '😢', surprised: '😮', curious: '🧐', thinking: '🤔', waiting: '⏳', love: '❤️', sleepy: '😴', confused: '😵‍💫', angry: '😠'
};

/** Yuz ifodasi (ko'z + og'iz + qosh) — SVG'da `data-face` orqali almashadi. */
export type Face = 'sing' | 'idle' | 'happy' | 'joy' | 'excited' | 'sad' | 'surprised' | 'curious' | 'thinking' | 'waiting' | 'love' | 'sleepy' | 'sleep' | 'confused' | 'angry' | 'focus' | 'worried';
/** Qo'lidagi/atrofidagi narsa. */
export type Prop = 'note' | 'trophy' | 'none' | 'laptop' | 'bubble' | 'plane' | 'clock' | 'sparks' | 'broom' | 'pencil' | 'glass' | 'cloud' | 'zzz' | 'heart' | 'wifi' | 'question' | 'bang' | 'anger' | 'tear' | 'check' | 'hearts';
/** Tana harakati (CSS animatsiya). */
export type Motion = 'idle' | 'walk' | 'bounce' | 'jump' | 'wave' | 'type' | 'nod' | 'shake' | 'sway' | 'sweep' | 'droop' | 'hop' | 'float' | 'tremble' | 'tilt' | 'lean' | 'throw' | 'catch' | 'spin';

export type StateName =
  | 'idle' | 'wake' | 'greet' | 'enter' | 'typing' | 'longtyping' | 'send' | 'waiting' | 'received' | 'notice' | 'clean' | 'fix' | 'search'
  | 'move' | 'backup' | 'offline' | 'error' | 'success' | 'sleepy' | 'sleep' | 'tap' | 'record' | 'cleanup' | 'achieve'
  | 'wave' | 'heart' | 'jump' | 'hello' | 'joy' | 'surprise' | 'bye' | 'together' | 'love' | 'catch' | 'walk' | 'visit'
  | `emo_${Emotion}`;

export type StateDef = {face: Face; prop: Prop; motion: Motion; ms: number; prio: number; cooldown?: number};
// ms: bir martalik holat davomiyligi (0 — doimiy holat: shart bajarilib turguncha). prio: ustuvorlik (katta yutadi).
export const STATES: Record<string, StateDef> = {
  idle: {face: 'idle', prop: 'none', motion: 'idle', ms: 0, prio: 0},
  // doimiy (shart) holatlar
  typing: {face: 'focus', prop: 'laptop', motion: 'type', ms: 0, prio: 30},
  longtyping: {face: 'thinking', prop: 'bubble', motion: 'tilt', ms: 0, prio: 32},
  waiting: {face: 'waiting', prop: 'clock', motion: 'sway', ms: 0, prio: 20},
  search: {face: 'curious', prop: 'glass', motion: 'lean', ms: 0, prio: 36},
  backup: {face: 'focus', prop: 'cloud', motion: 'float', ms: 0, prio: 40},
  offline: {face: 'worried', prop: 'wifi', motion: 'tremble', ms: 0, prio: 85},
  sleepy: {face: 'sleepy', prop: 'none', motion: 'droop', ms: 0, prio: 5},
  sleep: {face: 'sleep', prop: 'zzz', motion: 'droop', ms: 0, prio: 6},
  // bir martalik holatlar
  wake: {face: 'happy', prop: 'sparks', motion: 'hop', ms: 1400, prio: 95},
  greet: {face: 'joy', prop: 'none', motion: 'wave', ms: 1800, prio: 90},
  enter: {face: 'curious', prop: 'none', motion: 'hop', ms: 900, prio: 45, cooldown: 400},
  move: {face: 'happy', prop: 'none', motion: 'hop', ms: 650, prio: 22, cooldown: 300},
  send: {face: 'joy', prop: 'plane', motion: 'throw', ms: 1300, prio: 60, cooldown: 500},
  received: {face: 'excited', prop: 'sparks', motion: 'bounce', ms: 1500, prio: 70, cooldown: 800},
  notice: {face: 'surprised', prop: 'bang', motion: 'hop', ms: 900, prio: 50, cooldown: 1500},
  clean: {face: 'focus', prop: 'broom', motion: 'sweep', ms: 1700, prio: 55, cooldown: 1200},
  fix: {face: 'focus', prop: 'pencil', motion: 'nod', ms: 1500, prio: 55, cooldown: 1200},
  error: {face: 'confused', prop: 'question', motion: 'shake', ms: 2000, prio: 88, cooldown: 2500},
  success: {face: 'joy', prop: 'check', motion: 'jump', ms: 1400, prio: 65, cooldown: 1500},
  tap: {face: 'happy', prop: 'none', motion: 'bounce', ms: 700, prio: 75, cooldown: 250},
  record: {face: 'sing', prop: 'note', motion: 'sway', ms: 0, prio: 34},
  cleanup: {face: 'focus', prop: 'broom', motion: 'sweep', ms: 0, prio: 42},
  walk: {face: 'happy', prop: 'none', motion: 'walk', ms: 0, prio: 4},
  visit: {face: 'happy', prop: 'plane', motion: 'walk', ms: 0, prio: 70},
  achieve: {face: 'joy', prop: 'trophy', motion: 'jump', ms: 2400, prio: 89, cooldown: 1000},
  // birgalikdagi (sinxron) harakatlar
  wave: {face: 'joy', prop: 'none', motion: 'wave', ms: 1800, prio: 80},
  hello: {face: 'happy', prop: 'sparks', motion: 'wave', ms: 1800, prio: 80},
  heart: {face: 'love', prop: 'heart', motion: 'throw', ms: 1600, prio: 80},
  catch: {face: 'love', prop: 'hearts', motion: 'catch', ms: 1700, prio: 81},
  jump: {face: 'excited', prop: 'sparks', motion: 'jump', ms: 1300, prio: 80},
  joy: {face: 'joy', prop: 'sparks', motion: 'bounce', ms: 1600, prio: 80},
  surprise: {face: 'surprised', prop: 'bang', motion: 'hop', ms: 1400, prio: 80},
  bye: {face: 'happy', prop: 'none', motion: 'wave', ms: 1900, prio: 80},
  together: {face: 'joy', prop: 'hearts', motion: 'spin', ms: 2200, prio: 92},
  love: {face: 'love', prop: 'hearts', motion: 'bounce', ms: 1800, prio: 80}
};
const EMO_DEF: Record<Emotion, Omit<StateDef, 'ms' | 'prio'>> = {
  happy: {face: 'happy', prop: 'sparks', motion: 'bounce'}, excited: {face: 'excited', prop: 'sparks', motion: 'jump'},
  sad: {face: 'sad', prop: 'tear', motion: 'droop'}, surprised: {face: 'surprised', prop: 'bang', motion: 'hop'},
  curious: {face: 'curious', prop: 'glass', motion: 'lean'}, thinking: {face: 'thinking', prop: 'bubble', motion: 'tilt'},
  waiting: {face: 'waiting', prop: 'clock', motion: 'sway'}, love: {face: 'love', prop: 'hearts', motion: 'bounce'},
  sleepy: {face: 'sleepy', prop: 'zzz', motion: 'droop'}, confused: {face: 'confused', prop: 'question', motion: 'shake'},
  angry: {face: 'angry', prop: 'anger', motion: 'tremble'}
};
for(const e of EMOTIONS) STATES['emo_' + e] = {...EMO_DEF[e], ms: 4200, prio: 78};

export const stateDef = (s: string): StateDef => STATES[s] || STATES.idle;

// ---------------------------------------------------------------- Event Manager
/** Ilova hodisalari: nomi → holat. `on`/`off` — doimiy shartlar (yozish, kutish, qidiruv, internet yo'q…). */
export const EVENT_STATE: Record<string, StateName> = {
  app_open: 'wake', chat_open: 'enter', typing: 'typing', long_typing: 'longtyping', message_sent: 'send', waiting_reply: 'waiting',
  message_received: 'received', message_elsewhere: 'notice', message_deleted: 'clean', message_edited: 'fix', search: 'search',
  screen_transition: 'move', backup_started: 'backup', offline: 'offline', error: 'error', success: 'success', sleepy: 'sleepy', sleep: 'sleep', tap: 'tap',
  recording: 'record', cleanup: 'cleanup', achievement: 'achieve'
};
export const CONDITIONS = new Set(['typing', 'long_typing', 'waiting_reply', 'search', 'backup_started', 'offline', 'sleepy', 'sleep', 'recording', 'cleanup', 'walk', 'visit']);

export type Playing = {state: StateName; until: number; started: number; key: string};
/**
 * Yagona Event Manager: bir martalik holatlar navbati (ustuvorlik bo'yicha, eskirganlari tashlanadi), doimiy shartlar
 * to'plami va takroriy hodisalarni to'xtatish. `tick(now)` qaysi holat ko'rinishi kerakligini qaytaradi.
 */
export class EventManager {
  private conds = new Map<string, number>();         // shart nomi → qachongacha (ms; Infinity — o'chirilguncha)
  private queue: {state: StateName; at: number; key: string}[] = [];
  private last = new Map<string, number>();          // holat → oxirgi boshlangan vaqt (cooldown)
  playing: Playing | null = null;
  speed = 1;
  static QUEUE_TTL = 2500;
  static QUEUE_MAX = 3;

  /** Bir martalik holat so'rash. Qaytaradi: qabul qilindimi (takror/past ustuvorlik bo'lsa false). */
  play(state: StateName, now: number, key = ''): boolean {
    const d = stateDef(state);
    const cd = d.cooldown || 0;
    const prev = this.last.get(state + key);
    if(cd && prev !== undefined && now - prev < cd) return false;
    if(this.playing && this.playing.until > now) {
      const cur = stateDef(this.playing.state);
      if(this.playing.state === state && this.playing.key === key) return false;              // ayni shu holat hozir o'ynayapti
      if(d.prio < cur.prio) {                                                                  // pastroq: navbatga
        if(this.queue.some((q) => q.state === state && q.key === key)) return false;
        this.queue.push({state, at: now, key});
        this.queue.sort((a, b) => stateDef(b.state).prio - stateDef(a.state).prio);
        this.queue.length = Math.min(this.queue.length, EventManager.QUEUE_MAX);
        return this.queue.some((q) => q.state === state && q.key === key);
      }
    }
    this.start(state, now, key);
    return true;
  }
  private start(state: StateName, now: number, key: string) {
    this.last.set(state + key, now);
    this.playing = {state, started: now, until: now + stateDef(state).ms / this.speed, key};
  }
  /** Doimiy shartni yoqish (ttl ms dan keyin o'zi o'chadi; 0 — o'chirilguncha). */
  on(cond: string, now: number, ttl = 0) { this.conds.set(cond, ttl ? now + ttl : Infinity); }
  off(cond: string) { this.conds.delete(cond); }
  has(cond: string, now: number) { const u = this.conds.get(cond); return u !== undefined && u > now; }
  /** Hozir ko'rinishi kerak bo'lgan holat. */
  tick(now: number): StateName {
    for(const [k, u] of this.conds) if(u <= now) this.conds.delete(k);
    if(this.playing && this.playing.until <= now) {
      this.playing = null;
      while(this.queue.length) {
        const q = this.queue.shift()!;
        if(now - q.at <= EventManager.QUEUE_TTL) { this.start(q.state, now, q.key); break; }
      }
    }
    if(this.playing) return this.playing.state;
    let best: StateName = 'idle', bp = -1;
    for(const c of this.conds.keys()) {
      const s = EVENT_STATE[c] || (c as StateName);
      const p = stateDef(s).prio;
      if(p > bp) { bp = p; best = s; }
    }
    return best;
  }
  /** Bir martalik holatni darrov to'xtatish (masalan, ekrandan ketganda). */
  clear() { this.playing = null; this.queue.length = 0; }
}

// ---------------------------------------------------------------- bo'sh turgandagi mikroharakatlar
export type Micro = 'blink' | 'double_blink' | 'look_left' | 'look_right' | 'look_up' | 'look_down' | 'tilt_left' | 'tilt_right' | 'hop' | 'stretch' | 'yawn' | 'glance' | 'wiggle';
const MICRO_WEIGHTS: Record<(typeof CHARACTERS)[number], Partial<Record<Micro, number>>> = {
  cheerful: {look_left: 3, look_right: 3, look_up: 2, tilt_left: 2, tilt_right: 2, hop: 3, wiggle: 3, glance: 2, stretch: 1},
  calm: {look_left: 3, look_right: 3, look_down: 2, tilt_left: 2, tilt_right: 2, glance: 2, stretch: 1},
  active: {look_left: 3, look_right: 3, look_up: 2, hop: 5, wiggle: 4, tilt_left: 2, tilt_right: 2, stretch: 2},
  serious: {look_left: 3, look_right: 3, look_down: 3, glance: 3, tilt_left: 1, tilt_right: 1},
  sleepy: {look_down: 3, yawn: 4, stretch: 2, look_left: 2, look_right: 2, tilt_left: 2, tilt_right: 2}
};
const MICRO_GAP: Record<(typeof CHARACTERS)[number], [number, number]> = {
  cheerful: [2200, 5200], calm: [3800, 8000], active: [1500, 3800], serious: [4000, 8500], sleepy: [3500, 7500]
};
/** Tasodifiy, lekin takrorlanmaydigan mikroharakatlar: oxirgi 2 tasi qaytarilmaydi, oraliq har safar boshqacha. */
export class IdleDirector {
  private recent: Micro[] = [];
  private rnd: () => number;
  constructor(rnd: () => number = Math.random) { this.rnd = rnd; }
  next(character: (typeof CHARACTERS)[number]): {micro: Micro; wait: number} {
    const w = MICRO_WEIGHTS[character] || MICRO_WEIGHTS.cheerful;
    const opts = (Object.keys(w) as Micro[]).filter((m) => !this.recent.includes(m));
    const total = opts.reduce((s, m) => s + (w[m] || 0), 0);
    let r = this.rnd() * total, micro = opts[0];
    for(const m of opts) { r -= w[m] || 0; if(r <= 0) { micro = m; break; } }
    this.recent.push(micro);
    if(this.recent.length > 2) this.recent.shift();
    const [a, b] = MICRO_GAP[character] || MICRO_GAP.cheerful;
    return {micro, wait: Math.round(a + this.rnd() * (b - a))};
  }
  /** Ko'z qisish oralig'i: odamdagidek 2–6 s, ba'zan ikki marta. */
  blink(): {double: boolean; wait: number} { return {double: this.rnd() < 0.18, wait: Math.round(2000 + this.rnd() * 4200)}; }
}

// ---------------------------------------------------------------- ikki foydalanuvchi sinxronizatsiyasi
/** Sherikka yuboriladigan hodisalar. Boshqa hech narsa (xabar matni, chat nomi…) yuborilmaydi. */
export const SYNC_KINDS = ['hello', 'wave', 'heart', 'jump', 'greet', 'joy', 'surprise', 'bye', 'emo', 'visit'] as const;
/** Mehmonga borganda yetkaziladigan tayyor gaplar. Erkin matn yuborilmaydi: real vaqt kanalidan faqat gap raqami boradi. */
export const VISIT_LINES = [
  ['👋', 'Salom!'], ['💚', 'Seni sog\'indim'], ['📞', 'Qo\'ng\'iroq qil'], ['🙏', 'Rahmat!'], ['🎉', 'Tabriklayman!'],
  ['☕', 'Choyga chiq'], ['⏳', 'Javobingni kutyapman'], ['🌙', 'Xayrli tun'], ['☀️', 'Xayrli tong'], ['🤗', 'Kechirasan']
] as const;
export type SyncKind = typeof SYNC_KINDS[number];
export const SYNC_LABEL: Record<Exclude<SyncKind, 'emo' | 'hello' | 'visit'>, [string, string]> = {
  wave: ['👋', 'Qo\'l silkitish'], heart: ['💚', 'Yurakcha'], jump: ['🦘', 'Birga sakrash'], greet: ['🙌', 'Salomlashish'],
  joy: ['🎉', 'Xursandchilik'], surprise: ['😮', 'Hayrat'], bye: ['👋🏻', 'Xayrlashish']
};
export type Packet = {k: SyncKind; n: string; r?: 1; e?: Emotion; l?: string; m?: Emotion; nm?: string; t?: number};
export const PACKET_MARK = 'tozachi';
/** Telegram `sendMessageEmojiInteraction` ichidagi JSON. `a: []` — rasmiy ilovalar bo'sh animatsiyani o'tkazib yuboradi. */
export function encodePacket(p: Packet): string {
  const o: any = {v: 1, a: [], [PACKET_MARK]: {k: p.k, n: p.n}};
  if(p.r) o[PACKET_MARK].r = 1;
  if(p.k === 'emo' && p.e) o[PACKET_MARK].e = p.e;
  if(p.l) o[PACKET_MARK].l = p.l;
  if(p.m) o[PACKET_MARK].m = p.m;
  if(p.nm) o[PACKET_MARK].nm = p.nm;
  if(p.k === 'visit') o[PACKET_MARK].t = p.t ?? 0;
  return JSON.stringify(o);
}
export const MAX_PACKET = 400;
/** Kelgan ma'lumotni qat'iy tekshiradi: faqat ruxsat etilgan hodisalar, uzunlik cheklangan, ko'rinish kodi tekshiriladi. */
export function decodePacket(data: unknown): Packet | null {
  if(typeof data !== 'string' || data.length > MAX_PACKET) return null;
  let o: any;
  try { o = JSON.parse(data); } catch{ return null; }
  const t = o?.[PACKET_MARK];
  if(!t || typeof t !== 'object') return null;
  if(!(SYNC_KINDS as readonly string[]).includes(t.k) || typeof t.n !== 'string' || !/^[a-z0-9]{4,12}$/.test(t.n)) return null;
  const p: Packet = {k: t.k, n: t.n};
  if(t.r === 1) p.r = 1;
  if(t.k === 'emo') { if(!(EMOTIONS as readonly string[]).includes(t.e)) return null; p.e = t.e; }
  if(t.l !== undefined) { if(!decodeLook(t.l)) return null; p.l = t.l; }
  if(t.m !== undefined) { if(!(EMOTIONS as readonly string[]).includes(t.m)) return null; p.m = t.m; }
  if(t.nm !== undefined) { if(typeof t.nm !== 'string' || sanitizeName(t.nm) !== t.nm) return null; p.nm = t.nm; }
  if(t.k === 'visit') { if(!Number.isInteger(t.t) || t.t < 0 || t.t >= VISIT_LINES.length) return null; p.t = t.t; }
  return p;
}
export const nonce = (rnd: () => number = Math.random) => Array.from({length: 8}, () => '0123456789abcdefghijklmnopqrstuvwxyz'[Math.floor(rnd() * 36)]).join('');

/** Kelgan paketlar: takrorini (bir xil nonce) va haddan ko'pini (sekundiga 3, daqiqasiga 40) tashlaydi. */
export class Inbox {
  private seen = new Map<string, number>();
  private times: number[] = [];
  accept(peer: string, p: Packet, now: number): boolean {
    for(const [k, t] of this.seen) if(now - t > 120_000) this.seen.delete(k);
    const key = peer + ':' + p.n;
    if(this.seen.has(key)) return false;
    this.times = this.times.filter((t) => now - t < 60_000);
    if(this.times.length >= 40 || this.times.filter((t) => now - t < 1000).length >= 3) return false;
    this.seen.set(key, now);
    this.times.push(now);
    return true;
  }
}

/** Yuborish navbati: sherik bo'yicha kamida `gap` ms oraliq; internet yo'q paytda kutadi (eskirganlari tashlanadi). */
export class Outbox {
  private q: {peer: string; p: Packet; at: number}[] = [];
  private lastSent = new Map<string, number>();
  blockedUntil = 0;
  gap: number; ttl: number; max: number;
  constructor(gap = 700, ttl = 15_000, max = 6) { this.gap = gap; this.ttl = ttl; this.max = max; }
  push(peer: string, p: Packet, now: number) {
    // bir xil turdagi kutayotgan paket yangisi bilan almashadi (masalan, ketma-ket 5 marta «yurakcha» → 1 ta)
    this.q = this.q.filter((x) => !(x.peer === peer && x.p.k === p.k && x.p.e === p.e && !x.p.r === !p.r));
    this.q.push({peer, p, at: now});
    if(this.q.length > this.max) this.q.splice(0, this.q.length - this.max);
  }
  /** Hozir yuborilishi mumkin bo'lgan paket (bo'lmasa null). */
  take(now: number, online: boolean): {peer: string; p: Packet} | null {
    this.q = this.q.filter((x) => now - x.at <= this.ttl);
    if(!online || now < this.blockedUntil) return null;
    const i = this.q.findIndex((x) => now - (this.lastSent.get(x.peer) ?? -Infinity) >= this.gap);
    if(i < 0) return null;
    const [x] = this.q.splice(i, 1);
    this.lastSent.set(x.peer, now);
    return {peer: x.peer, p: x.p};
  }
  /** FLOOD_WAIT_N: N sekund yubormaymiz. */
  flood(seconds: number, now: number) { this.blockedUntil = now + Math.min(Math.max(seconds, 1), 600) * 1000; }
  get size() { return this.q.length; }
}

/** Sherikdan kelgan paketga javob: mening Tozachim nima qiladi, sherigingki nima qiladi va javob qaytariladimi. */
export type Reaction = {peerState: StateName | null; myState: StateName | null; reply: Packet | null; peerOnline?: boolean};
export const TOGETHER_MS = 2500;
export function reactTo(p: Packet, o: {myLastJoyAt: number; now: number; autoReply: boolean; myLook?: string; myMood?: Emotion | null; helloAnswered: boolean; rnd?: () => number}): Reaction {
  const r = (k: SyncKind, extra: Partial<Packet> = {}): Packet | null => (p.r || !o.autoReply) ? null : {k, n: nonce(o.rnd), r: 1, ...extra};
  switch(p.k) {
    case 'hello': return {peerState: 'hello', myState: 'notice', reply: (p.r || o.helloAnswered) ? null : {k: 'hello', n: nonce(o.rnd), r: 1, l: o.myLook, ...(o.myMood ? {m: o.myMood} : {})}, peerOnline: true};
    case 'wave': return {peerState: 'wave', myState: p.r ? 'joy' : 'wave', reply: r('wave')};
    case 'greet': return {peerState: 'hello', myState: p.r ? 'joy' : 'hello', reply: r('greet')};
    case 'heart': return {peerState: 'heart', myState: 'catch', reply: r('joy')};
    case 'jump': return {peerState: 'jump', myState: 'jump', reply: r('jump')};
    case 'joy': {
      const together = o.now - o.myLastJoyAt <= TOGETHER_MS;
      return {peerState: together ? 'together' : 'joy', myState: together ? 'together' : 'joy', reply: together ? null : r('joy')};
    }
    case 'surprise': return {peerState: 'surprise', myState: 'surprise', reply: null};
    case 'bye': return {peerState: 'bye', myState: 'bye', reply: r('bye')};
    // mehmon keldi: mening Tozachim ko'rib quvonadi va (avtojavob yoqilgan bo'lsa) qo'l silkitib javob beradi
    case 'visit': return {peerState: 'hello', myState: 'notice', reply: r('wave')};
    case 'emo': {
      const e = p.e!;
      const mine: Partial<Record<Emotion, StateName>> = {sad: 'love', angry: 'surprise', love: 'catch', happy: 'joy', excited: 'jump', surprised: 'surprise', sleepy: 'emo_sleepy', confused: 'emo_thinking', thinking: 'emo_curious'};
      return {peerState: `emo_${e}`, myState: mine[e] || 'notice', reply: null};
    }
  }
  return {peerState: null, myState: null, reply: null};
}

// ---------------------------------------------------------------- ekran va joylashuv
export type Screen = 'overlay' | 'chatlist' | 'chat' | 'profile' | 'settings' | 'search' | 'hidden';
/** `calm` rejimida ham ko'rsatiladigan hodisalar (qolganlari jim o'tadi: Tozachi har narsaga sakrayvermaydi). */
const CALM_EVENTS = new Set(['tap', 'offline', 'error', 'cleanup', 'achievement', 'message_sent', 'message_received', 'typing', 'long_typing', 'recording']);
export const calmAllows = (type: string) => CALM_EVENTS.has(type);
/** Shu ekranda ko'rinsinmi. `peer` — ochiq chatda sherikning Tozachisi ham bor (yoki mehmon kelgan). */
export function showsOn(where: Behavior['where'], s: Screen, peer: boolean): boolean {
  if(s === 'hidden') return false;
  return where === 'always' || s === 'overlay' || s === 'chatlist' || (s === 'chat' && peer);
}
/** Ekran almashganda qanday o'tish: o'tish holati va yo'nalishi. */
export function transitionFor(from: Screen, to: Screen): {state: StateName; dir: -1 | 0 | 1} | null {
  if(from === to || to === 'hidden') return null;
  if(from === 'hidden') return {state: 'enter', dir: 0};
  const order: Screen[] = ['chatlist', 'search', 'chat', 'profile', 'settings'];
  const d = Math.sign(order.indexOf(to) - order.indexOf(from)) as -1 | 0 | 1;
  return {state: to === 'chat' ? 'enter' : 'move', dir: d};
}

/** Kuchsiz qurilma yoki Reduce Motion: harakat darajasi. */
export function motionLevel(o: {reduced: boolean; pref: Behavior['motion']; weak: boolean}): 'full' | 'lite' | 'static' {
  if(o.reduced || o.pref === 'reduced') return 'static';
  return o.weak ? 'lite' : 'full';
}

// ---------------------------------------------------------------- kunlik kayfiyat
export type Mood = {e: Emotion; day: string};
export const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** Kayfiyat faqat tanlangan kuni amal qiladi (ertasiga o'zi tushadi). */
export function activeMood(m: any, now: Date): Emotion | null {
  if(!m || !(EMOTIONS as readonly string[]).includes(m.e) || m.day !== dayKey(now)) return null;
  return m.e;
}

// ---------------------------------------------------------------- yutuqlar va qulflangan aksessuarlar
export type Stats = {lastDay: string; streak: number; best: number; sent: number; synced: number; together: number; cleaned: number};
export const EMPTY_STATS: Stats = {lastDay: '', streak: 0, best: 0, sent: 0, synced: 0, together: 0, cleaned: 0};
export function sanitizeStats(r: any): Stats {
  const n = (v: any) => Number.isFinite(+v) && +v > 0 ? Math.floor(+v) : 0;
  return {lastDay: typeof r?.lastDay === 'string' ? r.lastDay.slice(0, 10) : '', streak: n(r?.streak), best: n(r?.best), sent: n(r?.sent), synced: n(r?.synced), together: n(r?.together), cleaned: n(r?.cleaned)};
}
/** Toza ochilgan kun: ketma-ket kunlar soni. */
export function visitDay(s: Stats, now: Date): Stats {
  const today = dayKey(now);
  if(s.lastDay === today) return s;
  const y = new Date(now); y.setDate(y.getDate() - 1);
  const streak = s.lastDay === dayKey(y) ? s.streak + 1 : 1;
  return {...s, lastDay: today, streak, best: Math.max(s.best, streak)};
}
export type Unlock = {kind: 'hat' | 'extra' | 'neck' | 'outfit' | 'accent'; value: string};
export type Achievement = {id: string; icon: string; title: string; goal: number; value: (s: Stats) => number; unlock: Unlock};
export const ACHIEVEMENTS: Achievement[] = [
  {id: 'streak3', icon: '🔥', title: '3 kun ketma-ket', goal: 3, value: (s) => s.best, unlock: {kind: 'hat', value: 'beanie'}},
  {id: 'streak7', icon: '📅', title: '7 kun ketma-ket', goal: 7, value: (s) => s.best, unlock: {kind: 'extra', value: 'flower'}},
  {id: 'streak30', icon: '🏅', title: '30 kun ketma-ket', goal: 30, value: (s) => s.best, unlock: {kind: 'accent', value: '#22C55E'}},
  {id: 'sent100', icon: '✉️', title: '100 ta xabar', goal: 100, value: (s) => s.sent, unlock: {kind: 'hat', value: 'propeller'}},
  {id: 'sent1000', icon: '💬', title: '1000 ta xabar', goal: 1000, value: (s) => s.sent, unlock: {kind: 'extra', value: 'sparkle'}},
  {id: 'friend', icon: '🤝', title: 'Boshqa Tozachi bilan tanishish', goal: 1, value: (s) => s.synced, unlock: {kind: 'neck', value: 'bow'}},
  {id: 'together10', icon: '🎉', title: '10 marta birga quvonish', goal: 10, value: (s) => s.together, unlock: {kind: 'outfit', value: 'tee'}},
  {id: 'clean50', icon: '🧹', title: '50 ta narsani tozalash', goal: 50, value: (s) => s.cleaned, unlock: {kind: 'accent', value: '#0F2A4A'}}
];
/** «To'liq tarif» (Toza Premium) bilan ochiladigan narsalar. */
export const PREMIUM: Unlock[] = [
  {kind: 'hat', value: 'crown'}, {kind: 'outfit', value: 'hoodie'}, {kind: 'accent', value: '#FACC15'}, {kind: 'accent', value: '#8B5CF6'}
];
const sameU = (a: Unlock, b: Unlock) => a.kind === b.kind && a.value === b.value;
export function achieved(s: Stats): string[] { return ACHIEVEMENTS.filter((a) => a.value(s) >= a.goal).map((a) => a.id); }
/** Narsa qulflanganmi: qaysi yutuq yoki Premium kerak (null — ochiq). */
export function lockOf(u: Unlock, s: Stats, paid: boolean): {by: 'achievement'; a: Achievement} | {by: 'premium'} | null {
  const a = ACHIEVEMENTS.find((x) => sameU(x.unlock, u));
  if(a && a.value(s) < a.goal) return {by: 'achievement', a};
  if(!paid && PREMIUM.some((x) => sameU(x, u))) return {by: 'premium'};
  return null;
}
/** Qulflangan narsalar odatiy holatga qaytadi (masalan, obuna tugasa toj yechiladi). */
export function applyLocks(l: Look, s: Stats, paid: boolean): Look {
  const o: any = {...l};
  const fall: Record<string, string> = {hat: 'none', extra: 'none', neck: 'bandana', outfit: 'none', accent: DEFAULT_LOOK.accent};
  for(const k of ['hat', 'extra', 'neck', 'outfit', 'accent'] as const) if(lockOf({kind: k, value: o[k]}, s, paid)) o[k] = fall[k];
  return o;
}

// ---------------------------------------------------------------- bayramlar
export type Holiday = 'newyear' | 'navruz' | 'ramadan' | 'hayit';
export const HOLIDAY_LABEL: Record<Holiday, string> = {newyear: 'Yangi yil', navruz: 'Navro\'z', ramadan: 'Ramazon', hayit: 'Ramazon hayiti'};
/** Islomiy oy/kun (Intl taqvimi bo'yicha; brauzer bilmasa null). */
export function islamicDate(d: Date): {month: number; day: number} | null {
  try {
    const parts = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {month: 'numeric', day: 'numeric'}).formatToParts(d);
    const month = Number(parts.find((p) => p.type === 'month')?.value), day = Number(parts.find((p) => p.type === 'day')?.value);
    return month && day ? {month, day} : null;
  } catch{ return null; }
}
export function holidayFor(d: Date, islamic = islamicDate(d)): Holiday | null {
  const m = d.getMonth() + 1, day = d.getDate();
  if((m === 12 && day >= 25) || (m === 1 && day <= 7)) return 'newyear';
  if(m === 3 && day >= 18 && day <= 24) return 'navruz';
  if(islamic?.month === 10 && islamic.day <= 3) return 'hayit';
  if(islamic?.month === 9) return 'ramadan';
  return null;
}
export function holidayLook(l: Look, h: Holiday | null): Look {
  if(!h) return l;
  if(h === 'newyear') return {...l, hat: 'santa', extra: 'snow'};
  if(h === 'navruz') return {...l, hat: 'doppi', extra: 'tulips'};
  if(h === 'ramadan') return {...l, extra: 'lantern', mark: 'moon'};
  return {...l, hat: 'doppi', extra: 'sparkle'};
}

// ---------------------------------------------------------------- o'z rasmidan Tozachi
/**
 * Rasm fonini olib tashlash: chetlardan boshlab, chetdagi rangga yaqin (bir tekis fon) piksellarni shaffof qiladi.
 * Faqat chetga ulangan fon o'chadi, personaj ichidagi oq joylar (ko'z, tana) saqlanadi. `px` RGBA, joyida o'zgaradi.
 * Qaytaradi: o'chirilgan piksellar ulushi (0..1).
 */
export function removeBackground(px: Uint8ClampedArray, w: number, h: number, tol = 42): number {
  const at = (i: number) => [px[i * 4], px[i * 4 + 1], px[i * 4 + 2]];
  // fon rangi = to'rt burchakning o'rtachasi (shaffof burchaklar hisobga olinmaydi)
  const corners = [0, w - 1, (h - 1) * w, h * w - 1].filter((i) => px[i * 4 + 3] > 200);
  if(!corners.length) return 0;
  const bg = [0, 1, 2].map((c) => corners.reduce((a, i) => a + at(i)[c], 0) / corners.length);
  const dist = (i: number) => { const [r, g, b] = at(i); return Math.hypot(r - bg[0], g - bg[1], b - bg[2]); };
  const seen = new Uint8Array(w * h), stack: number[] = [];
  const push = (i: number) => { if(!seen[i] && px[i * 4 + 3] > 0 && dist(i) <= tol) { seen[i] = 1; stack.push(i); } else seen[i] = seen[i] || 2; };
  for(let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for(let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  let n = 0;
  while(stack.length) {
    const i = stack.pop()!, x = i % w, y = (i - x) / w;
    px[i * 4 + 3] = 0; n++;
    if(x > 0) push(i - 1); if(x < w - 1) push(i + 1); if(y > 0) push(i - w); if(y < h - 1) push(i + w);
  }
  // yumshoq chet: fonga tegib turgan, rangi fonga yaqin piksellar yarim shaffof
  for(let i = 0; i < w * h; i++) {
    if(seen[i] === 1 || px[i * 4 + 3] === 0) continue;
    const x = i % w, y = (i - x) / w;
    const edge = (x > 0 && seen[i - 1] === 1) || (x < w - 1 && seen[i + 1] === 1) || (y > 0 && seen[i - w] === 1) || (y < h - 1 && seen[i + w] === 1);
    if(edge) { const d = dist(i); if(d < tol * 2.2) px[i * 4 + 3] = Math.round(px[i * 4 + 3] * Math.min(1, d / (tol * 2.2))); }
  }
  return n / (w * h);
}
/** Shaffof bo'lmagan qismning chegarasi (rasmni kesish uchun). Bo'sh rasm uchun null. */
export function opaqueBox(px: Uint8ClampedArray, w: number, h: number): {x: number; y: number; w: number; h: number} | null {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for(let y = 0; y < h; y++) for(let x = 0; x < w; x++) if(px[(y * w + x) * 4 + 3] > 24) { if(x < x0) x0 = x; if(x > x1) x1 = x; if(y < y0) y0 = y; if(y > y1) y1 = y; }
  return x1 < 0 ? null : {x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1};
}
/** Rasmli Tozachida yuz o'zgarmaydi: hissiyot yonida kichik belgi bilan ko'rsatiladi. */
export const FACE_BADGE: Partial<Record<Face, string>> = {
  happy: '😊', joy: '😄', excited: '🤩', sad: '😢', surprised: '😮', curious: '🧐', thinking: '🤔', waiting: '⏳',
  love: '😍', sleepy: '🥱', sleep: '😴', confused: '😵‍💫', angry: '😠', worried: '😟', sing: '🎵'
};
