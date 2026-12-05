// Toza dizayn va animatsiya tizimi (runtime): ranglar, shrift, shisha, prujinali harakat, tebranish (haptic),
// yangi xabar/badge/status animatsiyalari, ulanish holati paneli (Dynamic Island uslubida), kuchsiz qurilmada yengillashtirish.
// Uslublar: ds-css.ts, toza mantiq va vaqtlar: ds-core.ts. tweb'ning API va backend mantiqiga tegmaydi: faqat ko'rinish.
// Reduce Motion / Telegram'dagi «Animatsiyalar» o'chiq bo'lsa harakat o'chadi (tweb body.animation-level-* bilan).
import rootScope from '@lib/rootScope';
import themeController from '@helpers/themeController';
import {DS_CSS} from './ds-css';
import {DARK, EASE, HAPTIC, Haptic, LIGHT, framesSlow, motionTier, paletteFor, springCss, springPoints, Tier, TierEnv} from './ds-core';
import {customPalette, scaleHaptic} from './qulay-core';
import type {CustomTheme, HapticLevel} from './qulay-core';

export type DsPrefs = {
  on: boolean;
  accent: 'ios' | 'theme' | 'custom'; // aksent: iOS ko'k, tanlangan mavzu rangi yoki rasmdan yasalgan shaxsiy mavzu
  custom?: CustomTheme;              // mavzu yaratuvchi (qulay-ui.ts)
  surfaces: boolean;                 // yumshoq fon ranglari (yorug'da kulrang, tungida grafit)
  glass: 'auto' | 'on' | 'off';      // Liquid Glass (blur)
  motion: 'auto' | 'full' | 'lite';  // animatsiya kuchi
  haptics: boolean;
  hapLevel?: HapticLevel;            // tebranish kuchi: 1 yengil, 2 o'rta, 3 kuchli
  swipe: 'auto' | 'on' | 'off';      // chatni surib arxivlash/o'chirish
  ptr: boolean;                      // tortib yangilash
  island: boolean;                   // yuqoridagi ulanish holati
};
const LS = 'toza_ds';
export const DS_EVENT = 'toza-ds';
const DEF: DsPrefs = {on: true, accent: 'ios', surfaces: true, glass: 'auto', motion: 'auto', haptics: true, swipe: 'auto', ptr: true, island: true};
const read = (): Partial<DsPrefs> => { try { return JSON.parse(localStorage.getItem(LS) || '{}') || {}; } catch{ return {}; } };
export const dsPrefs = (): DsPrefs => ({...DEF, ...read()});
export function setDsPrefs(p: Partial<DsPrefs>) {
  const prev = dsPrefs();
  try { localStorage.setItem(LS, JSON.stringify({...prev, ...p})); } catch{ /* xotira yopiq */ }
  applyDs(prev);
  window.dispatchEvent(new CustomEvent(DS_EVENT, {detail: p}));
}

// ---------------------------------------------------------------- qurilma va animatsiya darajasi
const env: TierEnv = {};
let saverActive = false;
/** Batareya tejash rejimi (qulay.ts) yoqilganda effektlar yengillashadi. */
export function setSaverTier(on: boolean) { if(on !== saverActive) { saverActive = on; applyDs(dsPrefs()); } }
const root = () => document.documentElement;
function twebLevel(): 0 | 1 | 2 | undefined {
  const b = document.body?.classList;
  if(!b) return undefined;
  if(b.contains('animation-level-2')) return 2;
  if(b.contains('animation-level-1')) return 1;
  if(b.contains('animation-level-0')) return 0;
  return undefined;
}
export function currentTier(): Tier {
  const n = navigator as any;
  return motionTier({
    ...env,
    lowBattery: env.lowBattery || saverActive,
    reduce: matchMedia?.('(prefers-reduced-motion: reduce)').matches,
    twebLevel: twebLevel(),
    cores: n.hardwareConcurrency,
    memory: n.deviceMemory,
    saveData: !!n.connection?.saveData,
    forced: dsPrefs().motion
  });
}
/** Nega shu daraja: sozlamalarda ko'rsatish uchun. */
export function tierReason(): string {
  const n = navigator as any, t = currentTier();
  if(t === 'off') return 'Tizimda «Harakatni kamaytirish» yoki Telegram\'da animatsiyalar o\'chiq';
  if(dsPrefs().motion !== 'auto') return 'Qo\'lda tanlangan';
  if(t === 'full') return 'Qurilma kuchli: hamma effektlar yoqilgan';
  if(saverActive) return 'Batareya tejash yoqilgan: effektlar yengillashtirildi';
  if(env.lowBattery) return 'Batareya kam: effektlar yengillashtirildi';
  if(env.slowFrames) return 'Ekran sekin chizyapti: effektlar yengillashtirildi';
  if(n.connection?.saveData) return 'Trafik tejash yoqilgan';
  return 'Qurilma kuchsizroq: shisha va murakkab effektlar o\'chirildi';
}

function ensureDsStyle() {
  if(document.getElementById('tz-ds-style')) return;
  const s = document.createElement('style'); s.id = 'tz-ds-style'; s.textContent = DS_CSS; document.head.append(s);
}
const glassOk = () => { try { return CSS.supports('backdrop-filter', 'blur(2px)') || CSS.supports('-webkit-backdrop-filter', 'blur(2px)'); } catch{ return false; } };
const linearOk = () => { try { return CSS.supports('transition-timing-function', 'linear(0, 1)'); } catch{ return false; } };
const DS_CLASSES = ['tz-ds', 'tz-glass', 'tz-m-full', 'tz-m-lite', 'tz-m-off', 'tz-swipe'];

/** Hamma klasslar va ranglarni hozirgi sozlamalarga qarab qo'yadi. */
export function applyDs(prev?: DsPrefs) {
  const p = dsPrefs(), el = root();
  el.classList.remove(...DS_CLASSES);
  if(p.on) {
    ensureDsStyle();
    const t = currentTier();
    el.classList.add('tz-ds', 'tz-m-' + t);
    if(p.glass === 'on' || (p.glass === 'auto' && t === 'full')) if(glassOk()) el.classList.add('tz-glass');
    if(swipeOn()) el.classList.add('tz-swipe');
    if(linearOk()) {
      el.style.setProperty('--tz-spring', springCss(springPoints(520, 38)));
      el.style.setProperty('--tz-spring-smooth', springCss(springPoints(300, 2 * Math.sqrt(300))));
    } else {
      el.style.setProperty('--tz-spring', EASE.out);
      el.style.setProperty('--tz-spring-smooth', EASE.ios);
    }
  }
  const colorsChanged = !prev || prev.on !== p.on || prev.accent !== p.accent || prev.surfaces !== p.surfaces || JSON.stringify(prev.custom) !== JSON.stringify(p.custom);
  if(colorsChanged) paint(!!prev);
}

/** Surish yoqilganmi: «avto» — papkalar (yuqoridagi yorliqlar) bo'lmasa, chunki ular ham surib almashtiriladi. */
export function swipeOn(): boolean {
  const p = dsPrefs();
  if(!p.on || p.swipe === 'off') return false;
  if(p.swipe === 'on') return true;
  const tabs = document.querySelectorAll('#folders-tabs .menu-horizontal-div-item, #folders-tabs > *');
  return tabs.length <= 1;
}

// ---------------------------------------------------------------- ranglar (tweb'ning o'z rang qo'yish funksiyasi orqali)
let painted = false;
function paint(userAction = false) {
  const p = dsPrefs(), tc = themeController as any;
  if(!p.on || (p.accent === 'theme' && !p.surfaces)) {
    if(painted && userAction) { painted = false; try { tc.setTheme?.(); } catch{ /* mavzu tayyor emas */ } }
    return;
  }
  if(painted && userAction) { try { tc.setTheme?.(); } catch{ /* mavzu tayyor emas */ } }   // avval asl ranglar, keyin bizniki (theme_changed orqali)
  const night = root().classList.contains('night');
  let themeName: string | undefined;
  try { themeName = tc.getTheme?.()?.name; } catch{ /* yo'q */ }
  const custom = p.accent === 'custom' && p.custom ? p.custom : null;
  const pal = paletteFor({night, themeName, accent: custom ? 'theme' : p.accent === 'custom' ? 'ios' : p.accent, surfaces: p.surfaces});
  if(custom) Object.assign(pal, customPalette(custom, night, {...(night ? DARK : LIGHT), ...pal}));
  for(const [name, hex] of Object.entries(pal)) {
    try { tc.applyAppColor?.({name, hex, element: root(), isNight: night}); } catch{ root().style.setProperty('--' + name, hex); }
  }
  painted = true;
}

// ---------------------------------------------------------------- tebranish
const IS_IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let lastHap = 0, iosSwitch: HTMLLabelElement | null = null;
/** Qisqa tebranish. Android: Vibration API. iPhone (iOS 18+): «switch» kalitini bosish tizim haptic'ini beradi. */
export function haptic(kind: Haptic = 'tap') {
  const p = dsPrefs();
  if(!p.on || !p.haptics || document.hidden) return;
  const now = performance.now();
  if(now - lastHap < 45) return;
  lastHap = now;
  const pat = scaleHaptic(HAPTIC[kind], p.hapLevel ?? 2);
  if(!pat) return;
  try { if(typeof navigator.vibrate === 'function' && navigator.vibrate(pat)) return; } catch{ /* yo'q */ }
  if(!IS_IOS) return;
  try {
    if(!iosSwitch?.isConnected) {
      iosSwitch = document.createElement('label');
      iosSwitch.setAttribute('aria-hidden', 'true');
      iosSwitch.style.cssText = 'position:fixed;left:-100px;top:0;width:1px;height:1px;opacity:0;pointer-events:none';
      const i = document.createElement('input'); i.type = 'checkbox'; i.setAttribute('switch', ''); i.tabIndex = -1; i.dataset.tzHap = '1';
      iosSwitch.append(i); document.body.append(iosSwitch);
    }
    iosSwitch.click();
  } catch{ /* yo'q */ }
}

// ---------------------------------------------------------------- yordamchi: elementni topib klass qo'yish
function flashClass(sel: string, cls: string, ms: number, tries = 10) {
  let n = 0;
  const find = () => {
    const el = document.querySelector<HTMLElement>(sel);
    if(el) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); setTimeout(() => el.classList.remove(cls), ms); return; }
    if(++n < tries) requestAnimationFrame(find);
  };
  requestAnimationFrame(find);
}
const on = () => root().classList.contains('tz-ds');

// ---------------------------------------------------------------- ulanish holati (Dynamic Island uslubida)
let island: HTMLElement | null = null, islandText: HTMLElement | null = null;
let netDown = false, syncing = false, offline = false, wasDown = false, showT = 0, hideT = 0, baseDc = 0, outbox = 0;
/** Yuborilmay navbatda turgan xabarlar soni (qulay.ts): internet yo'q paytda panelda ko'rinadi. */
export function setOutbox(n: number) { if(n !== outbox) { outbox = Math.max(0, n); islandUpdate(); } }
function islandEl() {
  if(island?.isConnected) return island;
  island = document.createElement('div'); island.className = 'tz-island'; island.hidden = true;
  island.setAttribute('role', 'status'); island.setAttribute('aria-live', 'polite');
  islandText = document.createElement('span');
  island.append(Object.assign(document.createElement('span'), {className: 'tz-island-spin'}), islandText);
  document.body.append(island);
  return island;
}
function islandUpdate() {
  const p = dsPrefs();
  const narrow = matchMedia('(max-width: 925px)').matches;
  const q = outbox && (offline || netDown) ? ` · navbatda ${outbox} ta xabar` : '';
  const want = (offline ? 'Internet yo\'q' : netDown ? 'Ulanmoqda…' : syncing ? 'Yangilanmoqda…' : '') + (offline || netDown ? q : '');
  if(!p.on || !p.island || !narrow) { if(island) island.hidden = true; return; }
  clearTimeout(hideT);
  if(want) {
    if(offline || netDown) wasDown = true;
    const el = islandEl();
    islandText!.textContent = want;
    el.classList.toggle('err', offline); el.classList.remove('ok');
    if(el.hidden && !showT) showT = window.setTimeout(() => { showT = 0; el.hidden = false; }, 700);   // qisqa uzilishda miltillamasin
    return;
  }
  clearTimeout(showT); showT = 0;
  if(island && !island.hidden) {
    if(wasDown) { islandText!.textContent = 'Ulandi'; island.classList.add('ok'); island.classList.remove('err'); }
    hideT = window.setTimeout(() => { if(island) island.hidden = true; }, wasDown ? 900 : 200);
  }
  wasDown = false;
}
function startIsland() {
  const mgr = (rootScope as any).managers;
  Promise.resolve(mgr?.apiManager?.getBaseDcId?.()).then((dc: number) => { baseDc = dc || 0; }).catch((): void => undefined);
  rootScope.addEventListener('connection_status_change' as any, (s: any) => {
    if(!s || s.isFileNetworker || (baseDc && s.dcId !== baseDc)) return;
    netDown = s.status !== 0;
    islandUpdate();
  });
  rootScope.addEventListener('state_synchronizing' as any, () => { syncing = true; islandUpdate(); });
  rootScope.addEventListener('state_synchronized' as any, () => { syncing = false; islandUpdate(); });
  window.addEventListener('offline', () => { offline = true; islandUpdate(); });
  window.addEventListener('online', () => { offline = false; islandUpdate(); });
}

// ---------------------------------------------------------------- xabar va chat animatsiyalari
const unreadSeen = new Map<string, number>();
function startChatMotion() {
  // yuborilgan xabar pastdan chiqadi (kelgani anim.ts da)
  rootScope.addEventListener('history_append', ({message}: any) => {
    if(!on() || !message?.mid || !message.pFlags?.out) return;
    flashClass(`.bubbles-inner .bubble[data-mid="${message.mid}"]`, 'tz-out-new', 700);
    haptic('tap');
  });
  // yuborildi: belgi «tiq» etib almashadi
  rootScope.addEventListener('message_sent' as any, ({mid}: any) => {
    if(!on() || !mid) return;
    flashClass(`.bubbles-inner .bubble[data-mid="${mid}"]`, 'tz-tick', 400, 20);
  });
  // yangi xabar: chatlar ro'yxatida badge sakraydi va qator yengil yonadi
  rootScope.addEventListener('dialog_unread' as any, ({peerId, dialog}: any) => {
    if(!on() || peerId === undefined) return;
    const k = String(peerId), n = Number(dialog?.unread_count) || 0, was = unreadSeen.get(k);
    unreadSeen.set(k, n);
    if(was === undefined || n <= was) return;
    const row = `.chatlist-chat[data-peer-id="${k}"]`;
    flashClass(`${row} .dialog-subtitle-badge-unread`, 'tz-bump', 300, 4);
    flashClass(row, 'tz-flash', 950, 4);
  });
  // chat ochilishi (keng ekranda, u yerda tweb surib ochmaydi): yumshoq kengayish
  const watchChats = () => {
    const box = document.querySelector('#column-center .chats-container');
    if(!box) return false;
    const seen = new WeakSet<Element>();
    const watchOne = (c: Element) => {
      if(seen.has(c)) return;
      seen.add(c);
      let was = c.classList.contains('active');
      new MutationObserver(() => {
        const now = c.classList.contains('active');
        if(now && !was && on() && matchMedia('(min-width: 926px)').matches) {
          const b = c.querySelector<HTMLElement>('.bubbles');
          if(b) { b.classList.remove('tz-chat-in'); void b.offsetWidth; b.classList.add('tz-chat-in'); setTimeout(() => b.classList.remove('tz-chat-in'), 400); }
        }
        was = now;
      }).observe(c, {attributes: true, attributeFilter: ['class']});
    };
    Array.from(box.children).forEach(watchOne);
    new MutationObserver(() => Array.from(box.children).forEach(watchOne)).observe(box, {childList: true});
    return true;
  };
  let n = 0; const t = window.setInterval(() => { if(watchChats() || ++n > 30) clearInterval(t); }, 1000);
}

// ---------------------------------------------------------------- umumiy javob: tebranish
function startFeedback() {
  document.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement;
    if(!t || t.dataset?.tzHap || !(t.type === 'checkbox' || t.type === 'radio')) return;
    haptic('select');
  }, true);
  document.addEventListener('contextmenu', () => { if(matchMedia('(pointer: coarse)').matches) haptic('heavy'); });
  // Toza oynalaridagi kalit/segment/asosiy tugma
  document.addEventListener('click', (e) => {
    const t = (e.target as HTMLElement)?.closest?.('.tz-row.tz-click, .tz-seg button, .tz-quick button, .tz-main');
    if(t) haptic('select');
  }, true);
}

/** Muvaffaqiyat/xato uchun vizual javob (Toza oynalari ishlatadi). */
export function feedback(el: HTMLElement | null | undefined, ok: boolean) {
  if(!el || !on()) return;
  const cls = ok ? 'tz-flash-ok' : 'tz-flash-err';
  el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
  setTimeout(() => el.classList.remove(cls), 600);
  haptic(ok ? 'success' : 'error');
}

// ---------------------------------------------------------------- kadr tezligi va batareya: kuchsiz qurilmada yengillashtirish
function measureFrames() {
  const deltas: number[] = [];
  let last = 0, n = 0;
  const step = (t: number) => {
    if(last && !document.hidden) deltas.push(t - last);
    last = t;
    if(++n < 90) requestAnimationFrame(step);
    else if(framesSlow(deltas) && !env.slowFrames) { env.slowFrames = true; applyDs(dsPrefs()); }
  };
  // ilova yuklanishi tugagach o'lchaymiz: yuklanish paytidagi sekinlik hisobga olinmasin
  setTimeout(() => requestAnimationFrame(step), 6000);
}
function watchBattery() {
  const nav = navigator as any;
  nav.getBattery?.().then((b: any) => {
    const upd = () => {
      const low = b.level < 0.15 && !b.charging;
      if(low !== !!env.lowBattery) { env.lowBattery = low; applyDs(dsPrefs()); }
    };
    upd();
    b.addEventListener?.('levelchange', upd); b.addEventListener?.('chargingchange', upd);
  }).catch((): void => undefined);
}

let started = false;
export function startDs() {
  if(started) return;
  started = true;
  applyDs();
  rootScope.addEventListener('theme_changed' as any, () => { painted = false; paint(); });
  // tweb'da animatsiya darajasi yoki Reduce Motion o'zgarsa
  const re = () => { const t = currentTier(); if(!root().classList.contains('tz-m-' + t)) applyDs(dsPrefs()); };
  if(document.body) new MutationObserver(re).observe(document.body, {attributes: true, attributeFilter: ['class']});
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener?.('change', re);
  try { startIsland(); } catch{ /* holat paneli muhim emas */ }
  try { startChatMotion(); } catch{ /* animatsiyalar muhim emas */ }
  try { startFeedback(); } catch{ /* tebranish muhim emas */ }
  measureFrames();
  watchBattery();
  import('./gestures').then((m) => m.startGestures()).catch((): void => undefined);
  import('./fx').then((m) => m.startFx()).catch((): void => undefined);
}
