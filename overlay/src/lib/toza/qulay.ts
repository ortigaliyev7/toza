// «Tezlik va qulaylik» runtime: tez ochilish (chatlar ro'yxati nusxasi), sust internet (navbat va rasmni kichraytirish),
// batareya tejash, bir qo'lda ishlatish, vidjet/tez harakatlar (?tz_open=...), qo'shimcha tebranishlar.
// Toza mantiq: qulay-core.ts; sozlamalar oynasi: qulay-ui.ts; jonli fonlar: livebg.ts; nusxani darrov chizish: overlay/toza-snap.html.
import rootScope from '@lib/rootScope';
import {hotReloadGuard} from '@lib/solidjs/hotReloadGuardProvider';
import {getCurrentAccount} from '@lib/accounts/getCurrentAccount';
import {appSettings, setAppSettings} from '@stores/appSettings';
import {unwrap} from 'solid-js/store';
import {haptic, setOutbox, setSaverTier} from './ds';
import {actionToast, slowOn} from './net';
import {
  ONEHAND_DEF, SAVER_DEF, SAVER_LITE_KEYS, SHRINK, SNAP_KEY, cleanSnapRows, fmtSize, launchAction, launchPeer, reachOffset, reachSwipe, saverWanted, shrinkPlan
} from './qulay-core';
import type {LaunchAction, OneHandPrefs, SaverPrefs, Snap, SnapRow} from './qulay-core';

const g = () => hotReloadGuard as any;
const root = () => document.documentElement;
const ls = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch{ return null; } },
  set: (k: string, v: string | null) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch{ /* xotira to'la yoki yopiq */ } }
};

// ---------------------------------------------------------------- sozlamalar
export type QulayPrefs = {snap: boolean; outbox: boolean; shrink: boolean; saver: SaverPrefs; onehand: OneHandPrefs};
const LS = 'toza_qulay';
export const QULAY_EVENT = 'toza-qulay';
const DEF: QulayPrefs = {snap: true, outbox: true, shrink: true, saver: SAVER_DEF, onehand: ONEHAND_DEF};
const readP = (): Partial<QulayPrefs> => { try { return JSON.parse(ls.get(LS) || '{}') || {}; } catch{ return {}; } };
export function qulayPrefs(): QulayPrefs {
  const r = readP();
  return {...DEF, ...r, saver: {...SAVER_DEF, ...r.saver}, onehand: {...ONEHAND_DEF, ...r.onehand}};
}
export function setQulayPrefs(p: Partial<QulayPrefs>) {
  const cur = qulayPrefs();
  const next = {...cur, ...p, saver: {...cur.saver, ...p.saver}, onehand: {...cur.onehand, ...p.onehand}};
  ls.set(LS, JSON.stringify(next));
  ls.set('toza_qulay_nosnap', next.snap ? null : '1');            // toza-snap.html JSON'ni o'qimasdan bilsin
  if(!next.snap) ls.set(SNAP_KEY, null);
  window.dispatchEvent(new CustomEvent(QULAY_EVENT, {detail: p}));
}

// ---------------------------------------------------------------- 1. tez ochilish: chatlar ro'yxati nusxasi
function mainList(): HTMLElement | null {
  return document.querySelector<HTMLElement>('#folders-container .chatlist');
}
function readRow(li: HTMLElement): Partial<SnapRow> | null {
  if(getComputedStyle(li).display === 'none') return null;          // yashirilgan chatlar nusxaga tushmaydi
  const id = li.dataset.peerId;
  if(!id) return null;
  const name = li.querySelector('.dialog-title .peer-title, .user-title')?.textContent || '';
  const subEl = li.querySelector<HTMLElement>('.dialog-subtitle');
  let s = '';
  if(subEl) { const c = subEl.cloneNode(true) as HTMLElement; c.querySelectorAll('.dialog-subtitle-badge, .sr-only').forEach((x) => x.remove()); s = c.textContent || ''; }
  const badge = li.querySelector<HTMLElement>('.dialog-subtitle-badge-unread');
  const u = badge && badge.classList.contains('unread') ? (badge.textContent || '').trim() : '';
  return {i: id, n: name, s, t: li.querySelector('.message-time')?.textContent || '', u, c: Math.abs(Number(id)) % 7, m: li.classList.contains('is-muted') ? 1 : undefined};
}
export function captureSnap(): Snap | null {
  if(!qulayPrefs().snap || ls.get('toza_lock')) { ls.set(SNAP_KEY, null); return null; }
  const list = mainList();
  if(!list) return null;
  const rows = cleanSnapRows(Array.from(list.querySelectorAll<HTMLElement>(':scope > .chatlist-chat[data-peer-id]')).slice(0, 30).map(readRow).filter(Boolean) as Partial<SnapRow>[]);
  if(rows.length < 3) return null;                                  // ro'yxat hali chizilmagan
  const snap: Snap = {v: 1, at: Date.now(), acc: Number(getCurrentAccount()) || 1, night: root().classList.contains('night'), rows};
  ls.set(SNAP_KEY, JSON.stringify(snap));
  return snap;
}
function startSnap() {
  ls.set('toza_qulay_nosnap', qulayPrefs().snap ? null : '1');
  const save = () => { try { captureSnap(); } catch{ /* nusxa muhim emas */ } };
  setTimeout(save, 5000);
  window.setInterval(() => { if(!document.hidden) save(); }, 45000);
  document.addEventListener('visibilitychange', () => { if(document.hidden) save(); });
  window.addEventListener('pagehide', save);
  rootScope.addEventListener('logging_out' as any, () => ls.set(SNAP_KEY, null));
  rootScope.addEventListener('account_switched' as any, () => ls.set(SNAP_KEY, null));
  // nusxadagi chat bosilgan bo'lsa: ilova tayyor bo'lishi bilan o'sha chat ochiladi
  let tap: string | null = null;
  try { tap = sessionStorage.getItem('toza_snap_tap'); sessionStorage.removeItem('toza_snap_tap'); } catch{ /* yo'q */ }
  if(tap && /^-?\d+$/.test(tap)) openPeerWhenReady(Number(tap));
}
function openPeerWhenReady(peerId: number) {
  let n = 0;
  const t = window.setInterval(() => {
    const im = g().appImManager;
    if(im?.setInnerPeer) { clearInterval(t); try { im.setInnerPeer({peerId}); } catch{ /* ochilmadi */ } } else if(++n > 60) clearInterval(t);
  }, 150);
}

// ---------------------------------------------------------------- 2. sust internet: navbat va rasmni kichraytirish
const pending = new Set<string>();
function startOutbox() {
  const key = (sk: any, mid: any) => `${sk}:${mid}`;
  const upd = () => setOutbox(qulayPrefs().outbox ? pending.size : 0);
  rootScope.addEventListener('history_append', ({storageKey, message}: any) => {
    if(message?.pFlags?.is_outgoing) { pending.add(key(storageKey, message.mid)); upd(); }
  });
  rootScope.addEventListener('message_sent' as any, ({storageKey, tempId}: any) => { if(pending.delete(key(storageKey, tempId))) { upd(); haptic('success'); } });
  rootScope.addEventListener('message_error' as any, ({storageKey, tempId}: any) => { if(pending.delete(key(storageKey, tempId))) upd(); });
}

async function shrinkFile(f: File): Promise<File> {
  let bmp: ImageBitmap | null = null;
  try {
    bmp = await createImageBitmap(f);
    const plan = shrinkPlan({type: f.type, size: f.size, w: bmp.width, h: bmp.height});
    if(!plan) return f;
    const c = document.createElement('canvas'); c.width = plan.w; c.height = plan.h;
    const ctx = c.getContext('2d');
    if(!ctx) return f;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bmp, 0, 0, plan.w, plan.h);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', SHRINK.quality));
    if(!blob || blob.size >= f.size * 0.9) return f;
    return new File([blob], f.name.replace(/\.(png|webp|jpe?g)$/i, '') + '.jpg', {type: 'image/jpeg', lastModified: f.lastModified});
  } catch{ return f; } finally { bmp?.close?.(); }
}
/**
 * Sust internetda «Rasm yoki video» tanlanganda katta rasmlar yuborishdan oldin 1600 px gacha kichraytiriladi
 * (telefon rasmi 4–8 MB → ~300 KB). «Fayl» sifatida yuborilsa asl holicha qoladi. tweb'ga tegmaymiz:
 * tanlash hodisasini ushlab, kichraytirilgan fayllarni o'sha input'ga qo'yib, hodisani qayta yuboramiz.
 */
function startShrink() {
  document.addEventListener('change', (e) => {
    const inp = e.target as HTMLInputElement;
    if(!(inp instanceof HTMLInputElement) || inp.type !== 'file' || inp.dataset.tzShrink) return;
    if(!slowOn() || !qulayPrefs().shrink || typeof DataTransfer === 'undefined') return;
    const accept = inp.getAttribute('accept') || '';
    if(!/image\//.test(accept) || accept.includes('*')) return;
    const files = Array.from(inp.files || []);
    if(!files.some((f) => /^image\/(jpeg|png|webp)$/.test(f.type) && f.size >= SHRINK.minBytes)) return;
    e.stopImmediatePropagation();
    const before = files.reduce((a, f) => a + f.size, 0);
    // tweb fayl tanlash oynasi yopilgach ~1 soniya kutadi: kechiksak asl fayllarni o'tkazib yuboramiz
    const timeout = new Promise<File[]>((r) => setTimeout(() => r(files), 800));
    Promise.race([Promise.all(files.map(shrinkFile)), timeout]).then((out) => {
      try {
        const dt = new DataTransfer();
        out.forEach((f) => dt.items.add(f));
        inp.files = dt.files;
      } catch{ /* almashtirib bo'lmadi: asl fayllar */ }
      inp.dataset.tzShrink = '1';
      inp.dispatchEvent(new Event('change', {bubbles: true}));
      delete inp.dataset.tzShrink;
      const after = out.reduce((a, f) => a + f.size, 0);
      if(after < before * 0.9) actionToast(`Sust internet: rasm kichraytirildi (${fmtSize(before)} → ${fmtSize(after)}).`, undefined, 4000);
    });
  }, true);
}

// ---------------------------------------------------------------- 3. batareya tejash
let saverOn = false, battery: any = null;
export const saverActive = () => saverOn;
export const batteryInfo = (): {level?: number; charging?: boolean} | null => battery ? {level: battery.level, charging: battery.charging} : null;
async function setSaver(on: boolean, auto: boolean) {
  if(on === saverOn) return;
  saverOn = on;
  root().classList.toggle('tz-saver', on);
  setSaverTier(on);
  const s: any = unwrap(appSettings);
  try {
    if(on) {
      const prev: Record<string, boolean> = {};
      for(const k of SAVER_LITE_KEYS) prev[k] = !!s.liteMode?.[k];
      if(!ls.get('toza_saver_prev')) ls.set('toza_saver_prev', JSON.stringify(prev));
      await setAppSettings('liteMode', Object.fromEntries(SAVER_LITE_KEYS.map((k) => [k, true])) as any);
    } else {
      let prev: Record<string, boolean> | null = null;
      try { prev = JSON.parse(ls.get('toza_saver_prev') || 'null'); } catch{ /* buzilgan */ }
      ls.set('toza_saver_prev', null);
      if(prev) await setAppSettings('liteMode', prev as any);
    }
  } catch{ /* tweb sozlamalari tayyor emas */ }
  window.dispatchEvent(new CustomEvent('toza-saver', {detail: {on}}));
  if(auto && on) actionToast(`Batareya ${Math.round((battery?.level ?? 0) * 100)}%: tejash rejimi yoqildi (animatsiya, GIF va effektlar to'xtadi).`, ['O\'chirish', () => setQulayPrefs({saver: {...qulayPrefs().saver, mode: 'off'}})], 8000);
}
export function applySaver() {
  const want = saverWanted(qulayPrefs().saver, batteryInfo(), saverOn);
  setSaver(want, qulayPrefs().saver.mode === 'auto');
}
function startSaver() {
  // oldingi ochilishda yoqilgan qolgan bo'lsa (sahifa yopilib qolgan), tweb sozlamalarini qaytarib olamiz
  if(ls.get('toza_saver_prev')) { saverOn = true; root().classList.add('tz-saver'); setSaverTier(true); }
  const nav = navigator as any;
  if(nav.getBattery) {
    nav.getBattery().then((b: any) => {
      battery = b;
      b.addEventListener?.('levelchange', applySaver);
      b.addEventListener?.('chargingchange', applySaver);
      applySaver();
    }).catch(() => applySaver());
  } else applySaver();
  window.addEventListener(QULAY_EVENT, applySaver);
}

// ---------------------------------------------------------------- 4. bir qo'lda ishlatish
const ONEHAND_CSS = `
html.tz-1h #page-chats{transition:transform 320ms var(--tz-spring-smooth,cubic-bezier(.32,.72,0,1))}
html.tz-reach #page-chats{transform:translate3d(0,var(--tz-reach),0)}
.tz-reach-back{position:fixed;left:0;right:0;top:0;height:var(--tz-reach,40vh);z-index:6;display:none;border:0;padding:env(safe-area-inset-top) 0 0;
  background:rgba(0,0,0,.22);color:#fff;font:600 15px/1.3 var(--font-regular,system-ui,sans-serif);cursor:pointer}
html.tz-reach .tz-reach-back{display:block}
.tz-1h-search{display:none}
@media (max-width:600px){
  html.tz-1h .tz-1h-search{display:flex;position:fixed;z-index:4;width:52px;height:52px;border-radius:50%;border:0;align-items:center;justify-content:center;cursor:pointer;
    right:var(--tz-1h-x,20px);bottom:var(--tz-1h-y,160px);background:var(--surface-color,#fff);color:var(--primary-text-color,#000);box-shadow:0 2px 12px rgba(0,0,0,.22)}
  html.tz-1h-left .tz-1h-search{right:auto;left:var(--tz-1h-x,20px)}
  html.tz-1h-left #new-menu{right:auto!important;left:var(--tz-1h-x,20px)!important}
}`;
function ensureOneHandCss() {
  if(document.getElementById('tz-1h-style')) return;
  const st = document.createElement('style'); st.id = 'tz-1h-style'; st.textContent = ONEHAND_CSS; document.head.append(st);
}
/** Qidiruv tugmasini «yangi xabar» tugmasining ustiga qo'yadi (o'sha yonda). */
function placeSearch() {
  const fab = document.getElementById('new-menu');
  if(!fab) return;
  const r = fab.getBoundingClientRect();
  if(!r.height) return;
  const side = root().classList.contains('tz-1h-left') ? r.left : window.innerWidth - r.right;
  root().style.setProperty('--tz-1h-x', Math.max(8, Math.round(side + (r.width - 52) / 2)) + 'px');
  root().style.setProperty('--tz-1h-y', Math.round(window.innerHeight - r.top + 14) + 'px');
}
let reachBack: HTMLElement | null = null, reachT = 0;
const narrow = () => matchMedia('(max-width: 600px)').matches;
export function reach(on: boolean) {
  clearTimeout(reachT);
  const el = root();
  if(on === el.classList.contains('tz-reach')) return;
  if(on) {
    el.style.setProperty('--tz-reach', reachOffset(window.innerHeight) + 'px');
    if(!reachBack?.isConnected) {
      reachBack = Object.assign(document.createElement('button'), {type: 'button'});
      reachBack.className = 'tz-reach-back';
      reachBack.textContent = 'Tepaga qaytarish';
      reachBack.onclick = () => reach(false);
      document.body.append(reachBack);
    }
    el.classList.add('tz-reach');
    haptic('select');
    reachT = window.setTimeout(() => reach(false), 8000);
  } else {
    el.classList.remove('tz-reach');
  }
}
function applyOneHand() {
  const p = qulayPrefs().onehand;
  if(p.on) ensureOneHandCss();
  root().classList.toggle('tz-1h', p.on);
  root().classList.toggle('tz-1h-left', p.on && p.hand === 'left');
  if(!p.on) reach(false);
  let fab = document.querySelector<HTMLElement>('.tz-1h-search');
  if(p.on && !fab) {
    fab = Object.assign(document.createElement('button'), {type: 'button'});
    fab.className = 'tz-1h-search'; fab.setAttribute('aria-label', 'Qidiruv');
    fab.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M15.5 15.5 20 20" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
    fab.onclick = () => openSearch();
    const host = document.querySelector('#column-left .item-main') || document.body;
    host.append(fab);
  } else if(!p.on && fab) fab.remove();
  if(p.on) requestAnimationFrame(placeSearch);
}
function startOneHand() {
  applyOneHand();
  window.addEventListener(QULAY_EVENT, applyOneHand);
  // chatlar ro'yxati keyinroq chiziladi: qidiruv tugmasini qayta joylash
  let n = 0; const t = window.setInterval(() => { applyOneHand(); if(++n > 10) clearInterval(t); }, 1500);
  // pastki panel yoki yozish maydonida pastga surish → ekran pastga tushadi (iOS «Reachability» kabi)
  let sx = 0, sy = 0, st = 0, ok = false;
  document.addEventListener('touchstart', (e) => {
    const p = qulayPrefs().onehand;
    ok = false;
    if(!p.on || !p.reach || !narrow() || e.touches.length !== 1) return;
    const t = e.target as HTMLElement;
    if(!t?.closest?.('.tz-tabbar, .chat-input, .tz-1h-search')) return;
    const inp = t.closest<HTMLElement>('.input-message-input');
    if(inp && inp.scrollHeight > inp.clientHeight + 4) return;      // ko'p qatorli matnni aylantirishga xalaqit bermaslik
    ok = true; sx = e.touches[0].clientX; sy = e.touches[0].clientY; st = performance.now();
  }, {passive: true, capture: true});
  document.addEventListener('touchend', (e) => {
    if(!ok) return;
    ok = false;
    const c = e.changedTouches[0];
    if(c && reachSwipe(c.clientX - sx, c.clientY - sy, performance.now() - st)) reach(!root().classList.contains('tz-reach'));
  }, {passive: true, capture: true});
  // tushirilgan ekranda biror narsa bosilsa: amal bajarilgach joyiga qaytadi
  document.addEventListener('click', (e) => {
    if(!root().classList.contains('tz-reach') || (e.target as HTMLElement)?.closest?.('.tz-reach-back')) return;
    clearTimeout(reachT); reachT = window.setTimeout(() => reach(false), 250);
  }, true);
  window.addEventListener('resize', () => { reach(false); if(qulayPrefs().onehand.on) placeSearch(); });
}

// ---------------------------------------------------------------- 7. vidjet va tez harakatlar
function openSearch() {
  const inp: HTMLInputElement | undefined = g().appSidebarLeft?.inputSearch?.input || document.querySelector<HTMLInputElement>('#column-left .input-search input');
  if(!inp) return false;
  inp.focus(); inp.click();
  return true;
}
export function runLaunch(a: LaunchAction, peerId?: number | null): boolean {
  const im = g().appImManager;
  if(a === 'peer') { if(!im?.setInnerPeer || !peerId) return false; im.setInnerPeer({peerId}); return true; }
  if(a === 'search') return openSearch();
  if(a === 'saved') { if(!im?.setInnerPeer || !rootScope.myId) return false; im.setInnerPeer({peerId: rootScope.myId}); return true; }
  if(a === 'compose') {
    const sb = g().appSidebarLeft, tabs = g().tabs;
    if(!sb?.createTab || !tabs?.AppContactsTab) return false;
    sb.createTab(tabs.AppContactsTab).open();
    return true;
  }
  // o'qilmagan: birinchi o'qilmagan chatni ochish
  const li = Array.from(document.querySelectorAll<HTMLElement>('#folders-container .chatlist-chat[data-peer-id]'))
  .find((x) => x.querySelector('.dialog-subtitle-badge-unread.unread') && !x.classList.contains('is-muted'));
  if(!li) return !!document.querySelector('#folders-container .chatlist-chat');
  im?.setInnerPeer?.({peerId: Number(li.dataset.peerId)});
  return true;
}
function startLaunch() {
  const a = launchAction(location.search), peer = launchPeer(location.search);
  if(!a) return;
  try { const u = new URL(location.href); u.searchParams.delete('tz_open'); u.searchParams.delete('p'); history.replaceState(history.state, '', u.toString()); } catch{ /* yo'q */ }
  let n = 0;
  const t = window.setInterval(() => { if((document.querySelector('#folders-container .chatlist-chat') && runLaunch(a, peer)) || ++n > 40) clearInterval(t); }, 300);
}

// ---------------------------------------------------------------- 8. qo'shimcha tebranishlar
function startMoreHaptics() {
  document.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if(!t?.closest) return;
    if(t.closest('.popup-button.danger, .btn-menu-item.danger')) haptic('warning');          // o'chirish, chiqish
    else if(t.closest('.reactions-element .reaction, .bubble-reactions .reaction, .reaction-sticker')) haptic('select');   // reaksiya
    else if(t.closest('.btn-menu-item')) haptic('tap');                                       // menyu bandi
  }, true);
  window.addEventListener('toza-rec', () => haptic('heavy'));                                // ovoz yozish boshlandi/tugadi
  rootScope.addEventListener('history_delete' as any, () => { if(Date.now() - lastDanger < 4000) haptic('success'); });
  document.addEventListener('pointerdown', (e) => { if((e.target as HTMLElement)?.closest?.('.popup-button.danger')) lastDanger = Date.now(); }, true);
}
let lastDanger = 0;

let started = false;
export function startQulay() {
  if(started) return;
  started = true;
  const safe = (fn: () => void) => { try { fn(); } catch{ /* bitta qism ishlamasa boshqalari ishlayversin */ } };
  safe(startSnap);
  safe(startOutbox);
  safe(startShrink);
  safe(startSaver);
  safe(startOneHand);
  safe(startLaunch);
  safe(startMoreHaptics);
  import('./livebg').then((m) => m.startLiveBg()).catch((): void => undefined);
}
