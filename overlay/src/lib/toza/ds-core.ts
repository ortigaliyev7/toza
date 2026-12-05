// Toza dizayn tizimi: toza mantiq (tweb'ga va DOM'ga bog'liq emas), sinovlar: tests/ds.test.mjs.
// Ranglar, animatsiya vaqtlari, prujina (spring) egri chiziqlari, qurilma kuchiga qarab animatsiya darajasi va
// chatni surish (swipe) qarorlari shu yerda. ds.ts ularni ilovaga qo'yadi.

/** Animatsiya vaqtlari (ms). Hamma joyda shular ishlatiladi: bir xil ritm. */
export const MOTION = {
  press: 120,      // tugma bosilishi: 100–150
  micro: 180,      // kalit, belgi, nuqta: 150–200
  chat: 300,       // chat ochilishi, xabar chiqishi: 250–350
  sheet: 360,      // pastki oyna (bottom sheet): 300–400
  page: 380,       // sahifa almashishi: 300–450
  max: 450         // murakkab animatsiya chegarasi
} as const;
export type MotionToken = keyof typeof MOTION;

/** Tugma bosilganda kichrayish. */
export const PRESS_SCALE = 0.97;

export type Palette = Record<string, string>;
/** iOS ko'k aksent. */
export const ACCENT = '#0A84FF';

/** Yorug' rejim: yumshoq kulrang fon, oq kartalar. */
export const LIGHT: Palette = {
  'primary-color': ACCENT,
  'background-color': '#F2F2F7',
  'surface-color': '#FFFFFF',
  'border-color': '#E5E5EA',
  'secondary-text-color': '#8A8A8E',
  'secondary-color': '#C7C7CC',
  'danger-color': '#FF3B30',
  'green-color': '#34C759',
  'input-search-background-color': '#FFFFFF'
};
/** Tungi rejim: sof qora emas, chuqur grafit. */
export const DARK: Palette = {
  'primary-color': ACCENT,
  'background-color': '#151618',
  'surface-color': '#1E1F22',
  'message-background-color': '#26272B',
  'border-color': '#2C2D31',
  'secondary-text-color': '#9A9BA1',
  'secondary-color': '#5A5B61',
  'danger-color': '#FF453A',
  'green-color': '#30D158',
  'body-background-color': '#151618',
  'input-search-background-color': '#26272B'
};

/**
 * Qaysi ranglar qo'yiladi. Foydalanuvchi o'z mavzusini (rangli/maxsus) tanlagan bo'lsa, fon ranglariga tegilmaydi,
 * faqat aksent (agar «iOS ko'k» tanlangan bo'lsa). Standart kunduzgi/tungi mavzuda butun palitra qo'yiladi.
 */
export function paletteFor(opts: {night: boolean; themeName?: string; accent: 'ios' | 'theme'; surfaces: boolean}): Palette {
  const base = opts.night ? DARK : LIGHT;
  const standard = !opts.themeName || ['day', 'night', 'light', 'system'].includes(opts.themeName);
  const out: Palette = {};
  if(opts.surfaces && standard) for(const k in base) if(k !== 'primary-color') out[k] = base[k];
  if(opts.accent === 'ios') out['primary-color'] = ACCENT;
  return out;
}

/**
 * Prujina (spring) harakati: massa 1, `stiffness` va `damping` bilan 0 dan 1 gacha boradi.
 * CSS `linear()` funksiyasi uchun nuqtalar qaytariladi: brauzer uni GPU'da, asosiy oqimni band qilmasdan ijro etadi.
 * Natija vaqtga bog'liq emas (normallashtirilgan): davomiylikni MOTION dan olamiz.
 */
export function springPoints(stiffness = 420, damping = 34, samples = 32): number[] {
  const w0 = Math.sqrt(stiffness), zeta = damping / (2 * Math.sqrt(stiffness));
  const x = (t: number) => {
    if(zeta < 1) {
      const wd = w0 * Math.sqrt(1 - zeta * zeta);
      return 1 - Math.exp(-zeta * w0 * t) * (Math.cos(wd * t) + (zeta * w0 / wd) * Math.sin(wd * t));
    }
    return 1 - Math.exp(-w0 * t) * (1 + w0 * t);           // kritik so'ndirish: sakrashsiz
  };
  // to'xtash vaqti: |1 - x| < 0.002 bo'lib qolgan birinchi payt
  let settle = 0;
  for(let t = 0; t < 4; t += 0.002) {
    let ok = true;
    for(let u = t; u < t + 0.25; u += 0.01) if(Math.abs(1 - x(u)) > 0.002) { ok = false; break; }
    if(ok) { settle = t; break; }
  }
  if(!settle) settle = 4;
  const pts: number[] = [];
  for(let i = 0; i <= samples; i++) pts.push(i === samples ? 1 : Math.round(x(settle * i / samples) * 1000) / 1000);
  pts[0] = 0;
  return pts;
}
export const springCss = (pts: number[]) => `linear(${pts.join(', ')})`;
/** Eng katta oshib ketish (overshoot): 0.02 = 2%. «Ortiqcha sakrashsiz» talabi uchun sinovda tekshiriladi. */
export const overshoot = (pts: number[]) => Math.max(0, ...pts.map((v) => v - 1));

/** Tayyor prujinalar: yumshoq (sakrashsiz) va tezkor (1–3% yengil sakrash). */
export const SPRINGS = {
  smooth: () => springCss(springPoints(300, 2 * Math.sqrt(300))),   // kritik: sahifa, pastki oyna
  snappy: () => springCss(springPoints(520, 38))                     // kalit, indikator, menyu
};
/** linear() ishlamaydigan eski brauzerlar uchun yaqin bezier. */
export const EASE = {
  out: 'cubic-bezier(.22, 1, .36, 1)',       // tez boshlanib yumshoq to'xtaydi
  ios: 'cubic-bezier(.32, .72, 0, 1)',       // iOS pastki oyna egri chizig'i
  inOut: 'cubic-bezier(.65, 0, .35, 1)'
};

export type Tier = 'full' | 'lite' | 'off';
export type TierEnv = {
  reduce?: boolean;          // tizimda «harakatni kamaytirish»
  twebLevel?: 0 | 1 | 2;     // tweb'ning o'z animatsiya darajasi (body.animation-level-N)
  cores?: number;            // navigator.hardwareConcurrency
  memory?: number;           // navigator.deviceMemory (GB)
  saveData?: boolean;        // trafik tejash
  lowBattery?: boolean;      // batareya < 15% va quvvatlanmayapti
  slowFrames?: boolean;      // birinchi soniyalarda kadrlar sekin
  forced?: 'auto' | 'full' | 'lite';
};
/**
 * Animatsiya darajasi: full — hammasi; lite — shisha (blur), parallaks, stagger va shimmer o'chadi, harakat qisqaradi;
 * off — faqat holat o'zgarishi (Reduce Motion yoki Telegram'da animatsiyalar o'chiq).
 */
export function motionTier(e: TierEnv): Tier {
  if(e.reduce || e.twebLevel === 0) return 'off';
  if(e.forced === 'full') return 'full';
  if(e.forced === 'lite') return 'lite';
  if(e.twebLevel === 1) return 'lite';
  if(e.saveData || e.lowBattery || e.slowFrames) return 'lite';
  if(e.memory !== undefined && e.memory <= 2) return 'lite';
  // Safari/Firefox xotirani aytmaydi (iPhone ham shu): faqat juda kam yadroda yengillashtiramiz
  if(e.cores !== undefined && (e.memory === undefined ? e.cores <= 2 : e.cores <= 4 && e.memory <= 4)) return 'lite';
  return 'full';
}

/** Kadrlar oralig'i (ms) ro'yxatidan: sekinmi? (median > 22 ms ≈ 45 FPS dan past) */
export function framesSlow(deltas: number[]): boolean {
  const d = deltas.filter((x) => x > 0 && x < 500).sort((a, b) => a - b);
  if(d.length < 20) return false;
  return d[Math.floor(d.length / 2)] > 22;
}

// ---------------------------------------------------------------- chatni surish (swipe)
export const SWIPE = {
  start: 10,          // shuncha px dan keyin yo'nalish aniqlanadi
  ratio: 1.4,         // gorizontal harakat vertikaldan shuncha marta katta bo'lsa — surish
  action: 76,         // bitta tugma kengligi
  fullAt: 0.55        // qator kengligining shuncha qismi — to'liq surish (darrov arxivlash)
};
/** Barmoq harakati boshida: surishmi, aylantirishmi, hali nomaʼlummi. */
export function swipeIntent(dx: number, dy: number): 'swipe' | 'scroll' | 'wait' {
  const ax = Math.abs(dx), ay = Math.abs(dy);
  if(ax < SWIPE.start && ay < SWIPE.start) return 'wait';
  if(dx < 0 && ax > ay * SWIPE.ratio) return 'swipe';
  return 'scroll';
}
/** Surish masofasi (qarshilik bilan): tugmalardan keyin «rezina» kabi sekinlashadi. */
export function swipeOffset(dx: number, width: number, actions = 2): number {
  const open = SWIPE.action * actions;
  const d = Math.min(0, dx);
  if(-d <= open) return d;
  const extra = -d - open, room = Math.max(1, width - open);
  return -(open + room * (1 - Math.exp(-extra / room)) * 0.9);
}
/** Barmoq qo'yib yuborilganda: yopish, tugmalarni ochiq qoldirish yoki to'liq bajarish. */
export function swipeRelease(offset: number, width: number, velocity: number, actions = 2): 'close' | 'open' | 'full' {
  const open = SWIPE.action * actions;
  if(-offset >= width * SWIPE.fullAt) return 'full';
  if(velocity < -0.6 && -offset > open * 0.3) return 'open';     // tez surildi
  if(velocity > 0.4) return 'close';
  return -offset > open * 0.5 ? 'open' : 'close';
}

// ---------------------------------------------------------------- tortib yangilash
export const PTR = {trigger: 72, max: 110};
/** Tortish masofasi (qarshilik bilan) va tayyorlik (0..1). */
export function pullProgress(dy: number): {offset: number; p: number; ready: boolean} {
  const d = Math.max(0, dy);
  const offset = PTR.max * (1 - Math.exp(-d / PTR.max));
  const p = Math.min(1, offset / PTR.trigger);
  return {offset, p, ready: offset >= PTR.trigger};
}

// ---------------------------------------------------------------- tebranish (haptic)
export type Haptic = 'tap' | 'select' | 'success' | 'warning' | 'error' | 'heavy';
/** Android (Vibration API) uchun naqshlar, ms. Qisqa: «tiq» kabi. */
export const HAPTIC: Record<Haptic, number | number[]> = {
  tap: 8,
  select: 6,
  heavy: 18,
  success: [8, 60, 12],
  warning: [14, 80, 14],
  error: [20, 60, 20, 60, 20]
};
