// Chatni tezroq ochish: qaysi chatlar tarixini oldindan yuklash va qanday so'rov bilan (tweb'ga bog'liq emas, sinovlanadi).
// tweb chatni ochganda tarixni avval ishchining xotirasidan qidiradi; topsa, tarmoqni kutmasdan darrov chizadi.
// Biz o'sha xotirani foydalanuvchi bosishidan OLDIN to'ldiramiz: ro'yxatdagi tepadagi chatlar (ilova ochilgach, bo'sh paytda)
// va barmoq/sichqoncha tekkan chat (bosish tugashini kutmasdan).

/** tweb ochilishda so'raydigan eng ko'p xabar soni (bubbles.ts: min(40, ekran balandligi / 40)). Shundan kam bo'lsa xotira ishlamaydi. */
export const PAGE = 40;
/** Ilova ochilganda nechta chat oldindan yuklanadi. */
export const WARM_TOP = 6;
/** Bir chat qayta yuklanmaydi (ishchi xotirasida turadi, yangi xabarlarni o'zi qo'shib boradi). */
export const REFRESH_MS = 5 * 60_000;
/** Sichqoncha chat ustida shuncha tursa yuklanadi (ro'yxatdan shunchaki o'tib ketganda emas). */
export const HOVER_MS = 90;

export type DialogLite = {peerId: number; unread?: number; readMaxId?: number; topMessage?: number};
export type HistoryReq = {peerId: number; limit: number; offsetId?: number; backLimit?: number};

/** tweb'dagi kabi: o'qilmagan xabarlar ko'p bo'lsa chat birinchi o'qilmaganidan ochiladi, aks holda oxiridan. */
export function historyRequest(d: DialogLite): HistoryReq {
  if((d.unread || 0) > 1 && d.readMaxId && d.readMaxId < (d.topMessage || Infinity)) {
    return {peerId: d.peerId, offsetId: d.readMaxId, limit: PAGE, backLimit: PAGE};
  }
  return {peerId: d.peerId, limit: PAGE};
}

/** Oldindan yuklanadigan chatlar: ro'yxatda ko'rinib turgan tepadagilar, keyin oxirgi ochilganlar (takrorsiz). */
export function pickWarm(visible: number[], opened: Record<string, number>, n = WARM_TOP): number[] {
  const recent = Object.entries(opened).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([p]) => Number(p));
  const out: number[] = [];
  for(const p of [...visible.slice(0, n), ...recent]) {
    if(p && Number.isFinite(p) && !out.includes(p)) out.push(p);
    if(out.length >= n + 2) break;
  }
  return out;
}

/** Bir chatni qayta-qayta so'ramaslik uchun. */
export class Recent {
  private m = new Map<number, number>();
  private ttl: number;
  private now: () => number;
  constructor(ttl = REFRESH_MS, now: () => number = () => Date.now()) { this.ttl = ttl; this.now = now; }
  take(p: number): boolean {
    const t = this.m.get(p);
    if(t !== undefined && this.now() - t < this.ttl) return false;
    this.m.set(p, this.now());
    return true;
  }
  forget(p: number) { this.m.delete(p); }
}

/** Trafikni tejash rejimida yoki juda sekin aloqada oldindan yuklamaymiz (faqat bosilgan chat ochiladi). */
export function allowWarm(conn?: {saveData?: boolean; effectiveType?: string}): boolean {
  if(!conn) return true;
  return !conn.saveData && conn.effectiveType !== 'slow-2g' && conn.effectiveType !== '2g';
}
