// Chatni tezroq ochish (tweb bilan bog'lash). Mantiq: fastopen-core.ts.
// tweb chat ochilganda tarixni ishchi xotirasidan topsa, serverni kutmasdan darrov chizadi. Biz o'sha xotirani oldindan to'ldiramiz:
//  1) ilova ochilib, brauzer bo'sh qolganda — ro'yxatdagi tepadagi chatlar va oxirgi ochilganlar (bittadan, oraliq bilan);
//  2) sichqoncha chat ustida biroz turganda yoki barmoq tekkanda (touchstart) — bosish tugashini kutmasdan.
// Faqat o'qish: «o'qildi» yuborilmaydi (tarixni olish o'qish emas), xabar o'zgarmaydi. Xato bo'lsa jim o'tib ketadi: chat odatdagidek ochiladi.
import rootScope from '@lib/rootScope';
import {featureOn} from './features';
import {openedMap} from './opened';
import {allowWarm, historyRequest, HOVER_MS, pickWarm, Recent, type DialogLite} from './fastopen-core';

const recent = new Recent();
const mgrs = () => (rootScope as any).managers;

async function dialogOf(peerId: number): Promise<DialogLite | null> {
  const m = mgrs();
  if(peerId < 0 && await m.appPeersManager.isForum(peerId)) return null;          // forum: mavzular ro'yxati ochiladi, tarix emas
  const d = await m.appMessagesManager.getDialogOnly(peerId);
  if(!d) return null;
  return {peerId, unread: d.unread_count, readMaxId: d.read_inbox_max_id, topMessage: d.top_message};
}

/** Bitta chat tarixini ishchi xotirasiga oladi. */
export async function warmPeer(peerId: number): Promise<boolean> {
  if(!peerId || !featureOn('fastopen') || !recent.take(peerId)) return false;
  try {
    const d = await dialogOf(peerId);
    if(!d) return false;
    await mgrs().appMessagesManager.getHistory(historyRequest(d));
    return true;
  } catch{
    recent.forget(peerId);                                                        // keyingi safar yana urinib ko'radi
    return false;
  }
}

const peerOfEl = (t: EventTarget | null): number => {
  const li = (t as Element | null)?.closest?.('.chatlist-chat[data-peer-id]') as HTMLElement | null;
  if(!li || li.dataset.threadId || li.closest('.search-super, .search-group')) return 0;  // mavzular va qidiruv natijalari — tweb boshqacha ochadi
  return Number(li.dataset.peerId) || 0;
};

function visiblePeers(): number[] {
  const out: number[] = [];
  const h = window.innerHeight;
  for(const li of Array.from(document.querySelectorAll<HTMLElement>('#folders-container .chatlist-chat[data-peer-id]')).slice(0, 40)) {
    const r = li.getBoundingClientRect();
    if(r.height > 0 && r.bottom > 0 && r.top < h) out.push(Number(li.dataset.peerId));
  }
  return out;
}

async function warmTop() {
  if(!featureOn('fastopen') || !allowWarm((navigator as any).connection) || document.documentElement.classList.contains('tz-saver')) return;   // batareya tejashda oldindan yuklamaymiz
  for(const p of pickWarm(visiblePeers(), openedMap())) {
    if(document.hidden) return;
    if(await warmPeer(p)) await new Promise((r) => setTimeout(r, 350));          // serverga bir yo'la ko'p so'rov yubormaslik uchun
  }
}

let started = false;
export function startFastOpen() {
  if(started) return;
  started = true;
  // barmoq tekkanda: tweb chatni barmoq ko'tarilgandan keyin ochadi — so'rov shu paytdan boshlanadi (bosish uzoqroq bo'lsa tarix ulguradi)
  document.addEventListener('touchstart', (e) => { const p = peerOfEl(e.target); if(p) void warmPeer(p); }, {capture: true, passive: true});
  let hover: number | undefined;
  document.addEventListener('pointerover', (e) => {
    if(e.pointerType !== 'mouse') return;
    clearTimeout(hover);
    const p = peerOfEl(e.target);
    if(p) hover = window.setTimeout((): void => { void warmPeer(p); }, HOVER_MS);
  }, {capture: true, passive: true});
  // ro'yxat chizilib, ilova tinchigach (ochilishini sekinlashtirmaslik uchun)
  const ric = (window as any).requestIdleCallback as ((cb: () => void, o: {timeout: number}) => number) | undefined;
  window.setTimeout(() => { if(ric) ric((): void => { void warmTop(); }, {timeout: 4000}); else void warmTop(); }, 2500);
}
