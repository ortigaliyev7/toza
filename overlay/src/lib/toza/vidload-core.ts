// Video yuklanishini ko'rsatish: sof mantiq (DOM yo'q), tests/vidload.test.mjs bilan sinaladi.
// Ishlatilishi: vidload.ts (ko'rish oynasidagi video) va patches/0009 (tweb yuklash halqasidagi foiz).

export type Range = [number, number];

/** <video>.buffered → oddiy massiv (sinov uchun ham qulay). */
export function rangesOf(b: {length: number; start(i: number): number; end(i: number): number} | null | undefined): Range[] {
  const out: Range[] = [];
  if(!b) return out;
  for(let i = 0; i < b.length; i++) out.push([b.start(i), b.end(i)]);
  return out;
}

/** Videoning necha qismi yuklangan (0..1): barcha bo'laklar yig'indisi / davomiylik. */
export function loadedFraction(r: Range[], duration: number): number {
  if(!isFinite(duration) || duration <= 0) return 0;
  const s = [...r].filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0]);
  let sum = 0, end = -Infinity;
  for(const [a, b] of s) {
    const from = Math.max(a, end);
    if(b > from) sum += b - from;
    end = Math.max(end, b);
  }
  return Math.max(0, Math.min(1, sum / duration));
}

/** Hozirgi joydan oldinda necha soniya tayyor. */
export function aheadSec(r: Range[], t: number): number {
  for(const [a, b] of r) if(t >= a - 0.25 && t <= b) return Math.max(0, b - t);
  return 0;
}

/** Foiz: 0..100, butun. 99.5 dan yuqorisi — 100 (oxirgi kadrlar ko'pincha bo'lakka kirmaydi). */
export const pctOf = (f: number) => f >= 0.995 ? 100 : Math.max(0, Math.min(99, Math.floor(f * 100)));

export function fmtMB(bytes: number): string {
  if(!isFinite(bytes) || bytes <= 0) return '0 MB';
  const mb = bytes / 1048576;
  if(mb < 1) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`;
}

/** Yuklash halqasi ostidagi yozuv: «37% · 3.1 MB / 8.4 MB» (hajm noma'lum bo'lsa faqat foiz). */
export function ringLabel(done: number, total: number): string {
  if(!(total > 0)) return '';
  const p = Math.max(0, Math.min(99, Math.floor(done / total * 100)));
  return `${p}% · ${fmtMB(done)} / ${fmtMB(total)}`;
}

export type ChipState = {text: string; show: boolean; waiting: boolean};
/**
 * Ko'rish oynasidagi yozuv. Yuklanayotganda doim foiz ko'rinadi; ijro to'xtab kutayotganda
 * («waiting») — «Yuklanmoqda… 37%». Hammasi yuklangach yo'qoladi.
 */
export function chipState(o: {fraction: number; waiting: boolean; ahead: number; paused: boolean}): ChipState {
  const p = pctOf(o.fraction);
  if(p >= 100) return {text: '', show: false, waiting: false};
  if(o.waiting) return {text: `Yuklanmoqda… ${p}%`, show: true, waiting: true};
  return {text: `Yuklandi ${p}%`, show: true, waiting: false};
}

/**
 * Oqim «qotib» qoldimi: kutish holatida yuklangan qism STALL_MS davomida o'smasa — ha.
 * (Masalan, internet uzilib qaytganda tweb oqimi ba'zan javobsiz qoladi: unda «Qayta urinish» chiqadi.)
 */
export const STALL_MS = 15000;
export function isStalled(o: {waitingSince: number; lastGrowth: number; now: number}): boolean {
  if(!o.waitingSince) return false;
  return o.now - Math.max(o.waitingSince, o.lastGrowth) >= STALL_MS;
}
