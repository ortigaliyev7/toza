// Avtomatik ko'prik: oddiy foydalanuvchi hech narsa sozlamaydi. Telegram to'silgan yoki sekinlashtirilgan tarmoqda (Rossiya)
// Toza o'zi ko'prik orqali ulanadi, Telegram ochiq bo'lsa to'g'ridan qaytadi. Sahifa ochilganda, ishchi (worker) ishga
// tushishidan oldin yuklanadi (patches/0006, setWorkerProxy). tweb modullarini import qilmaydi: yengil bo'lsin.
//
// Ko'priklar: '1' — Toza serverining o'zi (nginx /tzws/), qo'shimcha — egasi Railway'dagi TOZA_RELAYS bilan beradigan
// zaxira serverlar (/toza-relays.json, tools/relays.sh). Ilovani yangilamasdan ko'prik qo'shish/almashtirish mumkin.
// Ko'prik ichini o'qiy olmaydi: Telegram ulanishi MTProto bilan shifrlangan.
import {gather, isRuZone, parseBad, parseRelays, pickRoute, type NetMode, type RouteProbe} from './net-core';

const LS_ROUTE = 'toza_bridge';            // '' | '1' | 'wss://…' (ishchi shu qiymatni oladi)
const LS_MODE = 'toza_net_mode';           // 'auto' (standart) | 'bridge' | 'direct'
const LS_RELAYS = 'toza_relays';           // oxirgi olingan zaxira ko'priklar ro'yxati (JSON)
const LS_BAD = 'toza_route_bad';           // ulanish ochilib, keyin muzlab qolgan yo'llar (JSON: {yo'l: qachongacha})
const SS_RELOADS = 'toza_route_reloads';   // bir sessiyada necha marta yo'l almashtirib qayta yuklandi
const SS_NOTE = 'toza_route_note';

const read = (k: string) => { try { return localStorage.getItem(k); } catch{ return null; } };
const write = (k: string, v: string | null) => { try { v === null || v === '' ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch{ /* xotira yopiq */ } };
const sread = (k: string) => { try { return sessionStorage.getItem(k); } catch{ return null; } };
const swrite = (k: string, v: string | null) => { try { v === null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v); } catch{ /* yopiq */ } };

export const netMode = (): NetMode => { const m = read(LS_MODE); return m === 'bridge' || m === 'direct' ? m : 'auto'; };
/** Hozirgi yo'l: '' (to'g'ridan), '1' (Toza serveri) yoki 'wss://…'. */
export const currentRoute = () => read(LS_ROUTE) || '';
export const routeLabel = (r = currentRoute()) => !r ? 'to\'g\'ridan' : r === '1' ? 'Toza serveri' : 'zaxira ko\'prik ' + r.replace('wss://', '');

const selfOrigin = () => (location.protocol === 'http:' ? 'ws://' : 'wss://') + location.host;
const originOf = (r: string) => r === '1' ? selfOrigin() : r;
const DIRECT = 'wss://kws2.web.telegram.org/apiws';
const viaRelay = (r: string) => originOf(r) + '/tzws/kws2/apiws';

/** Ulanishni sinash: ms (ochildi) yoki -1 (ochilmadi). */
export function probe(url: string, timeout = 6000): Promise<number> {
  return new Promise((resolve) => {
    const t0 = performance.now();
    let ws: WebSocket;
    let fin = false;
    const done = (v: number) => { if(fin) return; fin = true; clearTimeout(tm); try { ws.close(); } catch{ /* yopiq */ } resolve(v); };
    const tm = setTimeout(() => done(-1), timeout);
    try { ws = new WebSocket(url, 'binary'); } catch{ done(-1); return; }
    ws.onopen = () => done(Math.round(performance.now() - t0));
    ws.onerror = () => done(-1);
  });
}

/** Egasi bergan zaxira ko'priklar. Server javob bermasa — oxirgi saqlangan ro'yxat. */
export async function relayList(): Promise<string[]> {
  try {
    const ctl = new AbortController();
    const tm = setTimeout(() => ctl.abort(), 3000);
    const r = await fetch('/toza-relays.json', {cache: 'no-store', signal: ctl.signal});
    clearTimeout(tm);
    if(r.ok) {
      const list = parseRelays(await r.text(), location.host);
      write(LS_RELAYS, JSON.stringify(list));
      return list;
    }
  } catch{ /* tarmoq */ }
  return parseRelays(read(LS_RELAYS) || '[]', location.host);
}

/** Barcha yo'llarni oxirigacha sinash (sozlamalardagi «Aloqani tekshirish»). */
export async function probeAll(): Promise<{direct: number; relays: RouteProbe[]}> {
  const urls = ['1', ...await relayList()];
  const [direct, ...ms] = await Promise.all([probe(DIRECT), ...urls.map((u) => probe(viaRelay(u)))]);
  return {direct, relays: urls.map((url, i) => ({url, ms: ms[i]}))};
}

const tz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch{ return ''; } };
export const inRussia = () => isRuZone(tz());

/** Yo'lni qo'llash: ishchi yangi manzil bilan qayta ishga tushishi kerak, shuning uchun sahifa qayta yuklanadi. */
export function applyRoute(r: string, note = '') {
  write(LS_ROUTE, r);
  if(note) swrite(SS_NOTE, note);
  location.reload();
}

export function setNetMode(m: NetMode) {
  write(LS_MODE, m === 'auto' ? null : m);
  if(m === 'direct') { applyRoute(''); return; }
  checkRoute(false, true).catch((): void => undefined);
}

const wait = (ms: number) => new Promise<number>((r) => setTimeout(() => r(-1), ms));
const badRoutes = () => parseBad(read(LS_BAD), Date.now());
/** Yo'l tanlash uchun tez sinov. Telegram ochiq bo'lsa ko'priklarga tegilmaydi; yopiq bo'lsa birinchi ishlagan ko'prikdan keyin uzoq kutilmaydi. */
async function quickProbe(needRelay: boolean, bad: Record<string, number>): Promise<{direct: number; relays: RouteProbe[]}> {
  const d = '' in bad ? Promise.resolve(-1) : probe(DIRECT);
  if(!needRelay) {
    const ms = await Promise.race([d, wait(2500)]);
    if(ms >= 0) return {direct: ms, relays: []};
  }
  const urls = ['1', ...await relayList()].filter((u) => !(u in bad));
  const ms = await gather(urls.map((u) => probe(viaRelay(u))), 700);
  const relays = urls.map((url, i) => ({url, ms: ms[i]}));
  return {direct: ms.some((x) => x >= 0) ? await Promise.race([d, wait(0)]) : await d, relays};
}

/** Qo'ng'iroq yoki ovoz yozish paytida sahifani qayta yuklab bo'lmaydi. */
const busy = () => !!document.querySelector('body.is-calling, .popup-call, .popup-group-call, .is-recording');

let running = false;
/** onlyIfBroken: ish o'rtasida (tarmoq almashdi) — faqat hozirgi yo'l ishlamay qolsa almashtiramiz. force: foydalanuvchi o'zi tanladi (cheklovsiz).
 *  broken: hozirgi yo'l ochiladi, lekin ishlamayapti (netwatch.ts) — boshqasini tanlaymiz. */
export async function checkRoute(onlyIfBroken = false, force = false, broken = false) {
  if(running || !navigator.onLine) return;
  running = true;
  try {
    const mode = netMode();
    const cur = currentRoute();
    if(mode === 'direct' && !cur) return;
    if(onlyIfBroken && (cur || mode !== 'bridge') && await probe(cur ? viaRelay(cur) : DIRECT) >= 0) return;
    const ru = inRussia();
    const bad = force ? {} : badRoutes();
    // to'g'ridan yo'l uzoqroq (12 soat), ko'prik yarim soat chetga qo'yiladi: ko'prik odatda tez tuzaladi
    if(broken) bad[cur] = Date.now() + (cur ? 30 * 60e3 : 12 * 3600e3);
    const {direct, relays} = mode === 'direct' ? {direct: -1, relays: []} : await quickProbe(ru || mode === 'bridge', bad);
    const next = pickRoute({mode, current: cur, ru, direct, relays});
    if(next === cur) return;
    // cheksiz qayta yuklanmasin: bir sessiyada ko'pi bilan 2 marta o'zi almashtiradi
    const n = +(sread(SS_RELOADS) || 0);
    if(!force && (n >= 2 || busy())) return;
    if(force) write(LS_BAD, null); else if(broken) write(LS_BAD, JSON.stringify(bad));
    swrite(SS_RELOADS, String(n + 1));
    applyRoute(next, next ? 'Telegram\'ga to\'g\'ridan ulanish sekin yoki yopiq: Toza o\'zi ko\'prik orqali ulandi. VPN kerak emas.' : 'Telegram ochiq: Toza yana to\'g\'ridan ulanadi.');
  } finally { running = false; }
}

function toast(text: string) {
  const show = () => {
    const el = document.createElement('div');
    el.setAttribute('role', 'status');
    el.setAttribute('style', 'position:fixed;left:50%;transform:translateX(-50%);bottom:calc(76px + env(safe-area-inset-bottom));z-index:99999;max-width:min(440px,calc(100vw - 24px));padding:10px 14px;border-radius:16px;background:var(--surface-color,#fff);color:var(--primary-text-color,#000);box-shadow:0 6px 24px rgba(0,0,0,.3);font:500 14px/1.35 system-ui,sans-serif;border-left:4px solid #0d9488');
    el.textContent = text;
    el.onclick = () => el.remove();
    document.body.append(el);
    setTimeout(() => el.remove(), 9000);
  };
  setTimeout(show, 2500);
}

let started = false;
export function startAutoRoute() {
  if(started) return;
  started = true;
  const note = sread(SS_NOTE);
  if(note) { swrite(SS_NOTE, null); toast(note); }
  // ochilishni sekinlashtirmaslik uchun ozgina kutamiz; tweb shu vaqtda o'zi ulanishni boshlaydi. Rossiyada birinchi marta — darrov
  setTimeout(() => { checkRoute().catch((): void => undefined); }, inRussia() && !currentRoute() ? 0 : 800);
  // ochilgan, lekin muzlab qolgan ulanishni kuzatish (tweb hodisalari kerak, shuning uchun alohida va keyinroq)
  setTimeout(() => { import('./netwatch').then((m) => m.startNetWatch(() => checkRoute(false, false, true))).catch((): void => undefined); }, 2500);
  // tarmoq almashsa (Wi-Fi <-> mobil, VPN o'chdi) yoki uzoq vaqtdan keyin qaytilsa — hozirgi yo'l ishlamay qolgan bo'lsa almashtiramiz
  let hiddenAt = 0;
  window.addEventListener('online', () => { setTimeout(() => checkRoute(true).catch((): void => undefined), 1500); });
  document.addEventListener('visibilitychange', () => {
    if(document.hidden) { hiddenAt = Date.now(); return; }
    if(hiddenAt && Date.now() - hiddenAt > 5 * 60e3) checkRoute(true).catch((): void => undefined);
  });
}

try { if(typeof window !== 'undefined' && typeof document !== 'undefined') startAutoRoute(); } catch{ /* muhim emas */ }
