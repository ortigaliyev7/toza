// Qo'ng'iroq uchun qo'shimcha TURN serverlar (callInstance'dan chaqiriladi, patches/0005). Telegram'ning serverlariga qo'shimcha
// qilib beriladi, ularning o'rniga emas. Ikki manba:
//  - avtomatik: cheklangan tarmoqda (Rossiya yoki Toza ko'prigi orqali ulangan) egasining zaxira ko'priklari (TOZA_RELAYS) vaqtinchalik
//    login beradi (https://<ko'prik>/turn.json, relay/install.sh). TLS (TCP) orqali ham ishlaydi: UDP to'silgan tarmoqda ham ulanadi;
//  - qo'lda: foydalanuvchining o'z serveri (Toza sozlamalari -> Aloqa -> Kengaytirilgan).
import {parseTurn, type TurnServer} from './net-core';
import {currentRoute, inRussia, relayList} from './route';

export type TurnConf = {url: string; user: string; pass: string};
const LS = 'toza_turn', LS_AUTO = 'toza_route_turn';
export const turnConf = (): TurnConf => { try { return {url: '', user: '', pass: '', ...JSON.parse(localStorage.getItem(LS) || '{}')}; } catch{ return {url: '', user: '', pass: ''}; } };
export function setTurnConf(c: TurnConf) { try { localStorage.setItem(LS, JSON.stringify(c)); } catch{ /* xotira yopiq */ } }
export const validTurnUrl = (u: string) => /^turns?:[^\s]+$/i.test(u.trim());

/** Ko'priklar bergan, muddati o'tmagan TURN serverlar. */
export function autoTurn(now = Date.now()): TurnServer[] {
  try { return (JSON.parse(localStorage.getItem(LS_AUTO) || '[]') as TurnServer[]).filter((s) => s.exp * 1000 > now + 60e3 && s.urls?.length); } catch{ return []; }
}

/** Cheklangan tarmoqda login oldindan olinadi: qo'ng'iroq boshlanganda kutib turilmasin. */
export async function refreshTurn(): Promise<number> {
  if(!inRussia() && !currentRoute()) return 0;
  const found = await Promise.all((await relayList()).slice(0, 4).map(async(r): Promise<TurnServer | null> => {
    const host = r.replace('wss://', '');
    const ctl = new AbortController();
    const tm = setTimeout(() => ctl.abort(), 5000);
    try {
      const res = await fetch(`https://${host}/turn.json`, {cache: 'no-store', signal: ctl.signal, credentials: 'omit', referrerPolicy: 'no-referrer'});
      return res.ok ? parseTurn(await res.text(), host, Date.now()) : null;
    } catch{ return null; } finally { clearTimeout(tm); }
  }));
  const list = found.filter((s): s is TurnServer => !!s).slice(0, 2);          // ko'p TURN server ulanishni sekinlashtiradi
  if(list.length) try { localStorage.setItem(LS_AUTO, JSON.stringify(list)); } catch{ /* xotira yopiq */ }
  return list.length;
}

export function tozaIceServers(): RTCIceServer[] {
  const out: RTCIceServer[] = [];
  const c = turnConf();
  if(validTurnUrl(c.url)) out.push({urls: c.url.trim(), ...(c.user ? {username: c.user, credential: c.pass} : {})});
  for(const s of autoTurn()) out.push({urls: s.urls, username: s.username, credential: s.credential});
  return out;
}

let started = false;
export function startCallNet() {
  if(started) return;
  started = true;
  const go = () => { refreshTurn().catch((): void => undefined); };
  go();
  window.setInterval(go, 2 * 3600e3);
  // uxlab turgan ilova qaytganda login eskirgan bo'lishi mumkin
  document.addEventListener('visibilitychange', () => { if(!document.hidden && !autoTurn().length) go(); });
}
