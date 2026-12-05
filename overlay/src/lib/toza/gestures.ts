// Chatlar ro'yxatidagi imo-ishoralar (telefonda):
//  - chatni chapga surish: «Arxiv» va «O'chirish» tugmalari; oxirigacha surilsa darrov arxivlanadi (iOS/Android Telegram kabi);
//  - ro'yxat tepasida pastga tortish: yangilash (tweb'ning o'z forceGetDifference'i — ulanish tiklanganda ham shu chaqiriladi).
// Arxivlash va o'chirish tweb'ning o'z funksiyalari (editPeerFolders, o'chirish oynasi) bilan: yangi API mantiqi yo'q.
// Papkalar bo'lsa, ro'yxatni surish papka almashtiradi: «avto» rejimda surish shunda o'chadi (sozlamalarda «doim» tanlash mumkin).
import rootScope from '@lib/rootScope';
import {dsPrefs, haptic, swipeOn, DS_EVENT} from './ds';
import {SWIPE, pullProgress, swipeIntent, swipeOffset, swipeRelease} from './ds-core';
import {icon} from './icons';

type St = {
  row: HTMLElement | null; x0: number; y0: number; base: number; mode: 'wait' | 'swipe' | 'scroll' | 'pull';
  offset: number; lastX: number; lastT: number; v: number; width: number; full: boolean; opened: boolean;
  scroller?: HTMLElement | null; pull?: number;
};
let st: St | null = null;
let openRow: HTMLElement | null = null;
let blockClickUntil = 0;
const ACTS = 2;

const mgr = () => (rootScope as any).managers;
const peerOf = (row: HTMLElement) => row.dataset.peerId;

// ---------------------------------------------------------------- tugmalar
function acts(row: HTMLElement): HTMLElement {
  let a = row.querySelector<HTMLElement>(':scope > .tz-sw-acts');
  if(a) return a;
  a = document.createElement('div');
  a.className = 'tz-sw-acts';
  a.style.cssText = 'position:absolute;top:0;bottom:0;left:100%;width:0';
  const btn = (cls: string, ic: string, label: string, fn: () => void) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'tz-sw-act ' + cls; b.setAttribute('aria-label', label);
    b.append(icon(ic, 22), Object.assign(document.createElement('span'), {textContent: label}));
    const stop = (e: Event) => { e.stopPropagation(); };
    ['pointerdown', 'mousedown', 'touchstart'].forEach((ev) => b.addEventListener(ev, stop));
    b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); fn(); });
    a!.append(b);
    return b;
  };
  const arc = btn('arc', 'archive', 'Arxiv', () => archive(row));
  btn('del', 'trash', 'O\'chirish', () => remove(row));
  // arxivdagi chat bo'lsa — «Chiqarish»
  const id = peerOf(row);
  if(id) Promise.resolve(mgr()?.appMessagesManager?.getDialogOnly?.(+id)).then((d: any) => {
    if(d?.folder_id === 1) { arc.replaceChildren(icon('unarchive', 22), Object.assign(document.createElement('span'), {textContent: 'Chiqarish'})); arc.setAttribute('aria-label', 'Arxivdan chiqarish'); }
  }).catch((): void => undefined);
  row.classList.add('tz-sw-row');
  row.style.overflow = 'visible';
  row.append(a);
  return a;
}
function setOffset(row: HTMLElement, x: number, anim = false) {
  row.classList.toggle('tz-sw-anim', anim);
  row.style.transform = x ? `translate3d(${x}px,0,0)` : '';
  const a = row.querySelector<HTMLElement>(':scope > .tz-sw-acts');
  if(a) a.style.width = Math.max(0, -x) + 'px';
}
function closeRow(row: HTMLElement | null, anim = true) {
  if(!row) return;
  setOffset(row, 0, anim);
  const done = () => {
    if(row.style.transform) return;                      // yana ochilgan
    row.classList.remove('tz-sw-anim', 'tz-sw-row');
    row.style.overflow = '';
    row.querySelector(':scope > .tz-sw-acts')?.remove();
  };
  anim ? setTimeout(done, 320) : done();
  if(openRow === row) openRow = null;
}
async function archive(row: HTMLElement) {
  const id = peerOf(row);
  closeRow(row);
  if(!id) return;
  try {
    const m = mgr().appMessagesManager;
    const d = await m.getDialogOnly(+id);
    if(d) { await m.editPeerFolders([d.peerId ?? +id], d.folder_id === 1 ? 0 : 1); haptic('success'); }
  } catch{ haptic('error'); }
}
async function remove(row: HTMLElement) {
  const id = peerOf(row);
  closeRow(row, false);
  try { (await import('./fx')).rememberRow(row); } catch{ /* animatsiya muhim emas */ }
  if(!id) return;
  try { const m: any = await import('@components/popups/deleteDialog'); await m.default(+id); } catch{ /* oyna ochilmadi */ }
}

// ---------------------------------------------------------------- tortib yangilash
let ptrEl: HTMLElement | null = null;
function ptr(): HTMLElement {
  if(ptrEl?.isConnected) return ptrEl;
  ptrEl = document.createElement('div');
  ptrEl.className = 'tz-ptr'; ptrEl.setAttribute('aria-hidden', 'true');
  ptrEl.style.position = 'fixed';
  ptrEl.append(icon('arrowDown', 20));
  document.body.append(ptrEl);
  return ptrEl;
}
const storiesShown = () => {
  const s = document.querySelector<HTMLElement>('#column-left .stories-list');
  return !!s && s.childElementCount > 0 && s.offsetHeight > 0;
};
function ptrPlace(scroller: HTMLElement) {
  const r = scroller.getBoundingClientRect(), el = ptr();
  el.style.top = (r.top + 6) + 'px';
  el.style.left = (r.left + r.width / 2) + 'px';
}
function ptrShow(dy: number) {
  const {offset, p, ready} = pullProgress(dy), el = ptr();
  el.classList.remove('back');
  el.style.opacity = String(Math.min(1, p * 1.4));
  el.style.transform = `translateY(${offset * 0.7 - 40}px) rotate(${p * 180}deg)`;
  if(ready !== el.classList.contains('ready')) { el.classList.toggle('ready', ready); if(ready) haptic('select'); }
  return ready;
}
function ptrHide() {
  const el = ptr();
  el.classList.add('back'); el.classList.remove('ready', 'busy');
  el.style.opacity = '0'; el.style.transform = 'translateY(-40px)';
}
async function refresh() {
  const el = ptr();
  el.classList.add('busy', 'back'); el.classList.remove('ready');
  el.style.transform = `translateY(${pullProgress(9999).offset * 0.7 - 40 - 20}px)`;
  haptic('tap');
  const t0 = Date.now();
  const synced = new Promise<void>((res) => {
    const fn = () => { rootScope.removeEventListener('state_synchronized' as any, fn); res(); };
    rootScope.addEventListener('state_synchronized' as any, fn);
    setTimeout(fn, 4000);
  });
  try { await mgr()?.apiUpdatesManager?.forceGetDifference?.(); } catch{ /* tarmoq */ }
  await Promise.race([synced, new Promise((r) => setTimeout(r, 1500))]);
  await new Promise((r) => setTimeout(r, Math.max(0, 700 - (Date.now() - t0))));
  ptrHide();
}

// ---------------------------------------------------------------- barmoq
function onStart(e: TouchEvent) {
  if(e.touches.length !== 1 || !dsPrefs().on) { st = null; return; }
  const t = e.touches[0], target = e.target as HTMLElement;
  if(openRow && !openRow.contains(target)) closeRow(openRow);
  if(target.closest?.('.tz-sw-acts')) { st = null; return; }
  const row = target.closest?.<HTMLElement>('.chatlist .chatlist-chat');
  const scroller = target.closest?.<HTMLElement>('#folders-container .scrollable');
  st = {
    row, x0: t.clientX, y0: t.clientY, base: row && row === openRow ? -SWIPE.action * ACTS : 0, mode: 'wait',
    offset: 0, lastX: t.clientX, lastT: e.timeStamp, v: 0, width: row?.offsetWidth || 1, full: false, opened: false, scroller
  };
}
function onMove(e: TouchEvent) {
  if(!st) return;
  const t = e.touches[0], dx = t.clientX - st.x0, dy = t.clientY - st.y0;
  if(st.mode === 'wait') {
    if(st.row && swipeOn() && (st.base ? Math.abs(dx) > SWIPE.start && Math.abs(dx) > Math.abs(dy) : swipeIntent(dx, dy) === 'swipe')) {
      st.mode = 'swipe'; acts(st.row); openRow = st.row;
    } else if(dy > SWIPE.start && Math.abs(dy) > Math.abs(dx) && dsPrefs().ptr && st.scroller && st.scroller.scrollTop <= 0 && !storiesShown() && !document.querySelector('.tz-ptr.busy')) {
      st.mode = 'pull'; ptrPlace(st.scroller);
    } else if(Math.abs(dx) > SWIPE.start || Math.abs(dy) > SWIPE.start) {
      st.mode = 'scroll';
    }
  }
  if(st.mode === 'swipe') {
    if(e.cancelable) e.preventDefault();
    e.stopPropagation();                                   // tweb'ning papka surishi ushlamasin
    const dt = Math.max(1, e.timeStamp - st.lastT);
    st.v = st.v * 0.6 + ((t.clientX - st.lastX) / dt) * 0.4; st.lastX = t.clientX; st.lastT = e.timeStamp;
    const row = st.row!;
    st.offset = swipeOffset(st.base + dx, st.width, ACTS);
    setOffset(row, st.offset);
    const opened = -st.offset >= SWIPE.action * ACTS * 0.5, full = -st.offset >= st.width * SWIPE.fullAt;
    if(opened !== st.opened) { st.opened = opened; if(opened) haptic('select'); }
    if(full !== st.full) { st.full = full; row.querySelector('.tz-sw-acts')?.classList.toggle('full', full); haptic(full ? 'heavy' : 'select'); }
  } else if(st.mode === 'pull') {
    if(dy <= 0) { ptrHide(); st.mode = 'scroll'; return; }
    if(e.cancelable) e.preventDefault();
    st.pull = dy;
    ptrShow(dy);
  }
}
function onEnd() {
  const s = st; st = null;
  if(!s) return;
  if(s.mode === 'swipe' && s.row) {
    const row = s.row;
    blockClickUntil = Date.now() + 400;
    const r = swipeRelease(s.offset, s.width, s.v, ACTS);
    if(r === 'close') closeRow(row);
    else if(r === 'open') { setOffset(row, -SWIPE.action * ACTS, true); row.querySelector('.tz-sw-acts')?.classList.add('open'); openRow = row; }
    else { setOffset(row, -s.width, true); setTimeout(() => archive(row), 220); }
  } else if(s.mode === 'pull') {
    if(pullProgress(s.pull || 0).ready) refresh(); else ptrHide();
  }
}

let started = false;
export function startGestures() {
  if(started) return;
  started = true;
  if(!('ontouchstart' in window) && !navigator.maxTouchPoints) return;     // faqat sensorli ekranda
  const bind = () => {
    const host = document.getElementById('column-left');
    if(!host) return false;
    host.addEventListener('touchstart', onStart, {passive: true});
    host.addEventListener('touchmove', onMove, {passive: false});
    host.addEventListener('touchend', onEnd);
    host.addEventListener('touchcancel', onEnd);
    host.addEventListener('click', (e) => { if(Date.now() < blockClickUntil) { e.preventDefault(); e.stopPropagation(); } }, true);
    return true;
  };
  if(!bind()) { let n = 0; const t = window.setInterval(() => { if(bind() || ++n > 30) clearInterval(t); }, 1000); }
  // papkalar paydo bo'lsa/yo'qolsa yoki sozlama o'zgarsa
  window.addEventListener(DS_EVENT, () => { if(openRow) closeRow(openRow, false); document.documentElement.classList.toggle('tz-swipe', swipeOn()); });
  window.setInterval(() => { if(document.documentElement.classList.contains('tz-ds')) document.documentElement.classList.toggle('tz-swipe', swipeOn()); }, 5000);
}
