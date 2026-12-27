// «Tezlik va qulaylik» (tez ochilish, sust internet, batareya tejash, bir qo'lda, mavzu yaratuvchi, jonli fon, vidjet, tebranish):
// toza mantiq, tweb va DOM'ga bog'liq emas. Sinovlar: tests/qulay.test.mjs. Runtime: qulay.ts, qulay-ui.ts, livebg.ts.

// ---------------------------------------------------------------- 1. tez ochilish: chatlar ro'yxati nusxasi
/** Bitta chat qatori (faqat ko'rinadigan matn): i — peerId, n — nom, s — oxirgi xabar, t — vaqt, u — o'qilmaganlar, c — avatar rangi 0..6, m — ovozsiz. */
export type SnapRow = {i: string; n: string; s: string; t: string; u: string; c: number; m?: 1; p?: 1};
export type Snap = {v: 1; at: number; acc: number; night: boolean; rows: SnapRow[]};
export const SNAP_KEY = 'toza_snap';
export const SNAP_MAX_ROWS = 14;
/** Nusxa shuncha vaqtdan eski bo'lsa ko'rsatilmaydi (eskirgan ro'yxat chalg'itadi). */
export const SNAP_MAX_AGE = 14 * 24 * 3600e3;
const cut = (s: unknown, n: number) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
/** Qatorlarni tozalaydi va qisqartiradi: faqat matn, cheklangan uzunlik (localStorage kichik qolsin). */
export function cleanSnapRows(rows: Partial<SnapRow>[]): SnapRow[] {
  const out: SnapRow[] = [];
  for(const r of rows) {
    if(!r || !/^-?\d+$/.test(String(r.i ?? ''))) continue;
    const n = cut(r.n, 48);
    if(!n) continue;
    const row: SnapRow = {i: String(r.i), n, s: cut(r.s, 90), t: cut(r.t, 12), u: cut(r.u, 5), c: Math.abs(Math.trunc(Number(r.c) || 0)) % 7};
    if(r.m) row.m = 1;
    if(r.p) row.p = 1;
    out.push(row);
    if(out.length >= SNAP_MAX_ROWS) break;
  }
  return out;
}
/** Nusxani ko'rsatish mumkinmi: PIN qulf yo'q, akkaunt mos, juda eski emas. */
export function snapUsable(s: Snap | null | undefined, opts: {acc: number; locked: boolean; now: number}): boolean {
  return !!s && s.v === 1 && !opts.locked && s.acc === opts.acc && Array.isArray(s.rows) && s.rows.length > 0 && opts.now - s.at < SNAP_MAX_AGE;
}
/** Avatar o'rnida bosh harflar (emoji va belgilarsiz). */
export function initials(name: string): string {
  const w = String(name).split(/\s+/).map((x) => x.replace(/[^\p{L}\p{N}]/gu, '')).filter(Boolean);
  return ((w[0]?.[0] || '') + (w[1]?.[0] || '')).toUpperCase() || '•';
}

// ---------------------------------------------------------------- 2. sust internet: rasmni yuborishdan oldin kichraytirish
export const SHRINK = {minBytes: 1_200_000, maxSide: 1600, quality: 0.82};
/** Rasm kichraytirilsinmi va qanday o'lchamga. null — tegilmaydi. */
export function shrinkPlan(f: {type: string; size: number; w: number; h: number}): {w: number; h: number} | null {
  if(!/^image\/(jpeg|png|webp)$/.test(f.type) || f.size < SHRINK.minBytes) return null;
  const side = Math.max(f.w, f.h);
  if(!side) return null;
  const k = Math.min(1, SHRINK.maxSide / side);
  return {w: Math.max(1, Math.round(f.w * k)), h: Math.max(1, Math.round(f.h * k))};
}
export const fmtSize = (b: number) => b >= 1048576 ? (b / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';

// ---------------------------------------------------------------- 3. batareya tejash
export type SaverMode = 'auto' | 'on' | 'off';
export type SaverPrefs = {mode: SaverMode; at: number};          // at — shu foizdan pastda (avto)
export const SAVER_DEF: SaverPrefs = {mode: 'auto', at: 20};
/**
 * Batareya tejash yoqilsinmi. Avto: quvvat `at` foizdan past va zaryadlanmayapti. Ortga qaytish uchun 5% zaxira
 * (19% ↔ 20% atrofida miltillamasin), zaryadlash boshlansa darrov o'chadi.
 */
export function saverWanted(p: SaverPrefs, b: {level?: number; charging?: boolean} | null, active: boolean): boolean {
  if(p.mode === 'on') return true;
  if(p.mode === 'off' || !b || typeof b.level !== 'number') return false;
  if(b.charging) return false;
  const pct = b.level * 100;
  return active ? pct < p.at + 5 : pct < p.at;
}
/** Batareya tejashda o'chadigan tweb «Lite mode» kalitlari (qaytarishda eski qiymatlari tiklanadi). */
export const SAVER_LITE_KEYS = ['gif', 'video', 'effects', 'effects_premiumstickers', 'effects_reactions', 'effects_emoji', 'emoji_appear', 'stickers_chat', 'chat_spoilers', 'blur'] as const;

// ---------------------------------------------------------------- 4. bir qo'lda ishlatish
export type Hand = 'right' | 'left';
export type OneHandPrefs = {on: boolean; hand: Hand; reach: boolean};
export const ONEHAND_DEF: OneHandPrefs = {on: false, hand: 'right', reach: true};
/** Ekran pastga qancha tushiriladi (px): balandlikning ~40%, lekin juda kichik/katta ekranda chegaralangan. */
export const reachOffset = (vh: number) => Math.round(Math.min(Math.max(vh * 0.4, 180), 420));
/** Pastga surish imo-ishorasi: tez va ko'proq vertikal. */
export function reachSwipe(dx: number, dy: number, ms: number): boolean {
  return dy > 36 && Math.abs(dy) > Math.abs(dx) * 1.5 && ms < 600;
}

// ---------------------------------------------------------------- 5. mavzu yaratuvchi: rasmdan ranglar
export type Rgb = [number, number, number];
export const hexOf = (c: Rgb) => '#' + c.map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('').toUpperCase();
export function rgbOf(hex: string): Rgb {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if(!m) return [0, 0, 0];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function hsl([r, g, b]: Rgb): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if(!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
export function fromHsl(h: number, s: number, l: number): Rgb {
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
}
const lin = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
export const luminance = ([r, g, b]: Rgb) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
export function contrast(a: Rgb, b: Rgb): number {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
export function mix(a: string, b: string, t: number): string {
  const x = rgbOf(a), y = rgbOf(b);
  return hexOf([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t]);
}

/**
 * Rasm piksellaridan (RGBA) asosiy ranglar: 4 bitli kublar bo'yicha guruhlash, juda oq/qora/kulranglarni pastroq baholash,
 * bir-biriga yaqin ranglarni birlashtirish. Natija: ko'pdan kamga, `k` tagacha hex.
 */
export function extractPalette(px: ArrayLike<number>, k = 6): string[] {
  const buckets = new Map<number, {n: number; r: number; g: number; b: number}>();
  const step = Math.max(1, Math.floor(px.length / 4 / 6000)) * 4;   // ~6000 nuqta yetarli
  for(let i = 0; i + 3 < px.length; i += step) {
    if(px[i + 3] < 128) continue;
    const r = px[i], g = px[i + 1], b = px[i + 2];
    const key = (r >> 4) << 8 | (g >> 4) << 4 | (b >> 4);
    const o = buckets.get(key) || {n: 0, r: 0, g: 0, b: 0};
    o.n++; o.r += r; o.g += g; o.b += b;
    buckets.set(key, o);
  }
  const cand = [...buckets.values()].map((o) => {
    const c: Rgb = [o.r / o.n, o.g / o.n, o.b / o.n];
    const [, s, l] = hsl(c);
    const w = o.n * (0.35 + s) * (l < 0.08 || l > 0.94 ? 0.3 : 1);
    return {c, w};
  }).sort((a, b) => b.w - a.w);
  const out: Rgb[] = [];
  for(const {c} of cand) {
    if(out.every((o) => Math.hypot(o[0] - c[0], o[1] - c[1], o[2] - c[2]) > 48)) out.push(c);
    if(out.length >= k) break;
  }
  return out.map(hexOf);
}

/** Aksent uchun eng mos rang: to'yingan, juda och/to'q emas. Kulrang rasmda — Toza ko'ki. */
export function pickAccent(colors: string[]): string {
  let best = '', score = -1;
  colors.forEach((hex, i) => {
    const [, s, l] = hsl(rgbOf(hex));
    const sc = s * (1 - Math.abs(l - 0.5) * 1.4) * (1 - i * 0.06);
    if(s > 0.22 && sc > score) { score = sc; best = hex; }
  });
  return best || '#0A84FF';
}

/** Aksent fonda o'qiladigan bo'lsin (kamida 3:1): kunduzi to'qroq, tunda ochroq qilinadi, rang tusi saqlanadi. */
export function readableAccent(hex: string, night: boolean): string {
  const bg: Rgb = night ? [30, 31, 34] : [255, 255, 255];
  let [h, s, l] = hsl(rgbOf(hex));
  s = Math.max(s, 0.45);
  for(let i = 0; i < 40; i++) {
    const c = fromHsl(h, s, l);
    if(contrast(c, bg) >= 3) return hexOf(c);
    l = night ? Math.min(0.92, l + 0.03) : Math.max(0.12, l - 0.03);
  }
  return hexOf(fromHsl(h, s, l));
}

export type CustomTheme = {accent: string; tint: boolean};
/** Shaxsiy mavzuning tweb ranglari: aksent, chiquvchi xabar foni va (ixtiyoriy) aksentga moyil yumshoq fon. */
export function customPalette(t: CustomTheme, night: boolean, base: Record<string, string>): Record<string, string> {
  const a = readableAccent(t.accent, night);
  const out: Record<string, string> = {'primary-color': a};
  out['message-out-background-color'] = night ? mix('#1E1F22', a, 0.42) : mix('#FFFFFF', a, 0.2);
  if(t.tint) {
    for(const k of ['background-color', 'body-background-color']) if(base[k]) out[k] = mix(base[k], a, night ? 0.06 : 0.07);
    if(base['surface-color']) out['surface-color'] = mix(base['surface-color'], a, night ? 0.04 : 0.02);
  }
  return out;
}

// ---------------------------------------------------------------- 6. jonli chat fonlari
export type LiveBgId = 'none' | 'aurora' | 'waves' | 'stars' | 'bubbles' | 'flow' | 'image';
export const LIVE_BGS: {id: LiveBgId; name: string}[] = [
  {id: 'none', name: 'Odatiy'},
  {id: 'aurora', name: 'Shafaq'},
  {id: 'waves', name: 'To\'lqin'},
  {id: 'stars', name: 'Yulduzlar'},
  {id: 'bubbles', name: 'Pufakchalar'},
  {id: 'flow', name: 'Oqim'},
  {id: 'image', name: 'O\'z rasmim'}
];
export type BgPrefs = {def: LiveBgId; peers: Record<string, LiveBgId>; img?: string};
export const BG_DEF: BgPrefs = {def: 'none', peers: {}};
/** Shu chat uchun qaysi fon: o'zi uchun tanlangan bo'lsa o'sha, aks holda umumiy. Rasm yo'q bo'lsa «O'z rasmim» tanlanmaydi. */
export function bgFor(p: BgPrefs, peerId: string | number | undefined, hasImg: boolean): LiveBgId {
  const id = (peerId !== undefined && p.peers[String(peerId)]) || p.def;
  if(!LIVE_BGS.some((b) => b.id === id)) return 'none';
  return id === 'image' && !hasImg ? 'none' : id;
}
/** Fon harakatlanadimi: ekran ko'rinmasa, batareya tejashda yoki animatsiya o'chiq/yengil bo'lsa — to'xtagan (bitta kadr). */
export const bgAnimates = (e: {hidden: boolean; saver: boolean; tier: 'full' | 'lite' | 'off'}) => !e.hidden && !e.saver && e.tier === 'full';

// ---------------------------------------------------------------- 7. vidjet / tez harakatlar (ilovani ?tz_open=... bilan ochish)
export type LaunchAction = 'search' | 'saved' | 'compose' | 'unread' | 'peer';
export function launchAction(search: string): LaunchAction | null {
  const q = new URLSearchParams(search), v = q.get('tz_open');
  if(v === 'peer') return /^-?\d{1,20}$/.test(q.get('p') || '') ? 'peer' : 'unread';
  return v === 'search' || v === 'saved' || v === 'compose' || v === 'unread' ? v : null;
}
/** Vidjetdagi chat: ?tz_open=peer&p=<peerId>. */
export function launchPeer(search: string): number | null {
  const p = new URLSearchParams(search).get('p') || '';
  return /^-?\d{1,20}$/.test(p) ? Number(p) : null;
}

// ---------------------------------------------------------------- 8. tebranish kuchi
export type HapticLevel = 0 | 1 | 2 | 3;     // o'chiq, yengil, o'rta, kuchli
/** Naqshni kuchga moslab cho'zadi/qisqartiradi (Vibration API faqat davomiylikni biladi). Pauzalar o'zgarmaydi. */
export function scaleHaptic(p: number | number[], level: HapticLevel): number | number[] {
  if(!level) return 0;
  const k = level === 1 ? 0.7 : level === 3 ? 1.8 : 1;
  const f = (v: number) => Math.max(4, Math.round(v * k));
  return Array.isArray(p) ? p.map((v, i) => (i % 2 ? v : f(v))) : f(p);
}
