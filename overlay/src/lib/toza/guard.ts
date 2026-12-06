// Xavfsizlik: APK/dastur fayllari va xavfli havolalardan himoya (Toza sozlamalari → Xavfsizlik, ikkalasi ham sukut bo'yicha yoqilgan).
//  - Fayl: chatdagi .apk, .exe … o'zi yuklanmaydi (tweb'ning avto-yuklashi to'xtatiladi) va bosilganda ogohlantirish:
//    «Xavfli bo'lishi mumkin, ishonchingiz komil bo'lsagina o'rnating». Ulanish: patches/0009 → window.tozaFileGuard.
//  - Havola: bosish (click/auxclick, eng oldin — window capture) va window.open (tugmalar, safeWindowOpen) tekshiriladi.
//    Fishing/soxta sayt — bloklanadi, ochib bo'lmaydi; qisqartirilgan, yashirin, shubhali, APK havola — ogohlantirish + tasdiq.
//  - Chatda: xavfli havolalar qizil ⚠ bilan belgilanadi, APK fayl ostida «xavfli bo'lishi mumkin».
// Mantiq: guard-core.ts (sof, node sinovlari bor).
import {analyzeUrl, checkFile, DANGER_EXT} from './guard-core';
import type {Verdict} from './guard-core';
import {featureOn, FEATURES_EVENT} from './features';

const CSS_ID = 'tz-guard-css';
const h = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, any> = {}, ...kids: (Node | string)[]) => {
  const el = document.createElement(tag);
  Object.assign(el, props);
  kids.forEach((k) => el.append(k));
  return el;
};
const fileOn = () => featureOn('fileguard');
const linkOn = () => featureOn('linkguard');

const SHIELD = '<svg viewBox="0 0 24 24" width="34" height="34" aria-hidden="true"><path fill="currentColor" d="M12 2 4 5v6c0 5 3.4 9.7 8 11 4.6-1.3 8-6 8-11V5l-8-3Zm0 5a1.2 1.2 0 0 1 1.2 1.2v4.6a1.2 1.2 0 1 1-2.4 0V8.2A1.2 1.2 0 0 1 12 7Zm0 8.6a1.4 1.4 0 1 1 0 2.8 1.4 1.4 0 0 1 0-2.8Z"/></svg>';

function css() {
  if(document.getElementById(CSS_ID)) return;
  const docSel = (s: string) => DANGER_EXT.map((e) => `html.tz-fg .document.ext-${e}${s}`).join(',');
  const st = h('style', {id: CSS_ID});
  st.textContent = `
.tz-guard-back{position:fixed;inset:0;z-index:100000;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:16px;animation:tzgIn .16s ease-out}
.tz-guard{width:100%;max-width:400px;max-height:calc(100% - 24px);overflow:auto;background:var(--surface-color,#fff);color:var(--primary-text-color,#000);border-radius:18px;padding:22px 20px 16px;box-shadow:0 18px 50px rgba(0,0,0,.35);font:15px/1.45 var(--font-regular,system-ui,sans-serif);text-align:center}
.tz-guard-ic{width:64px;height:64px;margin:0 auto 10px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:#fff;background:#e53935}
.tz-guard.warn .tz-guard-ic{background:#f59e0b}
.tz-guard h3{margin:0 0 6px;font-size:19px;line-height:1.3}
.tz-guard-host{display:inline-block;max-width:100%;margin:2px 0 10px;padding:4px 10px;border-radius:8px;background:rgba(229,57,53,.1);color:#d32f2f;font:600 13px/1.4 ui-monospace,Menlo,monospace;word-break:break-all}
.tz-guard.warn .tz-guard-host{background:rgba(245,158,11,.14);color:#b45309}
.tz-guard ul{margin:0 0 10px;padding:0;list-style:none;text-align:left}
.tz-guard li{position:relative;padding:6px 0 6px 24px;border-top:1px solid var(--border-color,#e5e5e5)}
.tz-guard li:before{content:'⚠';position:absolute;left:2px;top:6px;color:#e53935}
.tz-guard.warn li:before{color:#f59e0b}
.tz-guard-tx{margin:0 0 14px;opacity:.85;text-align:left}
.tz-guard-tx b{opacity:1}
.tz-guard-btns{display:flex;flex-direction:column;gap:8px}
.tz-guard-btns button{min-height:46px;border:0;border-radius:12px;font:600 15px var(--font-regular,system-ui,sans-serif);cursor:pointer;padding:10px 14px}
.tz-guard-main{background:var(--primary-color,#3390ec);color:#fff}
.tz-guard-risk{background:transparent;color:#d32f2f;box-shadow:inset 0 0 0 1.5px rgba(211,47,47,.5)}
.tz-guard-risk:disabled{opacity:.45;cursor:default}
.tz-guard-hint{margin-top:10px;font-size:12.5px;opacity:.6}
@keyframes tzgIn{from{opacity:0}to{opacity:1}}
html.tz-lg a.tz-gl-block{color:#e53935!important;text-decoration:line-through wavy rgba(229,57,53,.7)!important}
html.tz-lg a.tz-gl-block:before{content:'⛔ ';text-decoration:none;display:inline}
html.tz-lg a.tz-gl-warn:before{content:'⚠ ';color:#f59e0b;display:inline}
${docSel(' .document-ico')}{background:#e53935!important}
${docSel(' .document-size:before')}{content:'⚠ Xavfli bo\\'lishi mumkin · ';color:#e53935;font-weight:600}
`;
  document.head.append(st);
}

const TXT = {
  file: 'Noma\'lum manbadan olingan ilova telefoningizni buzishi, SMS kodlar, bank kartasi va Telegram akkauntingizni o\'g\'irlashi mumkin. <b>Xavfli bo\'lishi mumkin — ishonchingiz komil bo\'lsagina o\'rnating.</b>',
  phish: 'Bu havola soxta yoki firibgar saytga olib borishi mumkin: parol, SMS kod yoki karta ma\'lumotlaringizni o\'g\'irlash uchun. <b>Xavfsizligingiz uchun Toza uni ochmaydi.</b>',
  hidden: 'Havola qayerga olib borishini yashiryapti. Yuborgan odamga ishonmasangiz, ochmang va hech qanday kod yoki parol kiritmang.',
  suspect: 'Sayt shubhali ko\'rinadi. Ishonchingiz komil bo\'lsagina oching va hech qanday kod, parol yoki karta raqamini kiritmang.'
};

type ModalOpts = {danger: boolean; title: string; host: string; reasons: string[]; text: string; go?: string; wait?: number; onGo?: (e: Event) => void};
let open: HTMLElement | null = null;
/** Ogohlantirish oynasi. `onGo` bo'lmasa — faqat «Tushunarli» (bloklangan). */
export function guardModal(o: ModalOpts): HTMLElement {
  css();
  open?.remove();
  const t0 = Date.now();
  const back = h('div', {className: 'tz-guard-back'});
  const close = () => { back.remove(); if(open === back) open = null; document.removeEventListener('keydown', esc, true); };
  // telefonda oyna barmoq hali ekranda turganda (mousedown) chiqadi: keyingi «click» uni darrov yopib/bosib yubormasin
  const fresh = () => Date.now() - t0 < 450;
  const esc = (e: KeyboardEvent) => { if(e.key === 'Escape') { e.stopPropagation(); close(); } };
  const box = h('div', {className: 'tz-guard' + (o.danger ? '' : ' warn')});
  box.setAttribute('role', 'alertdialog');
  box.setAttribute('aria-modal', 'true');
  const ic = h('div', {className: 'tz-guard-ic'}); ic.innerHTML = SHIELD;
  const tx = h('p', {className: 'tz-guard-tx'}); tx.innerHTML = o.text;
  const main = h('button', {type: 'button', className: 'tz-guard-main', onclick: () => { if(!fresh()) close(); }}, o.onGo ? 'Bekor qilish' : 'Tushunarli');
  const btns = h('div', {className: 'tz-guard-btns'}, main);
  if(o.onGo) {
    const label = o.go || 'Baribir ochish';
    const go = h('button', {type: 'button', className: 'tz-guard-risk'}, label) as HTMLButtonElement;
    let left = Math.max(0, Math.ceil((o.wait ?? 0) / 1000));
    const tick = () => { go.disabled = left > 0; go.textContent = left > 0 ? `${label} (${left})` : label; };
    tick();
    if(left > 0) { const iv = window.setInterval(() => { left--; tick(); if(left <= 0 || !back.isConnected) clearInterval(iv); }, 1000); }
    go.onclick = (e) => { if(go.disabled || fresh()) return; close(); o.onGo!(e); };
    btns.append(go);
  }
  box.append(ic, h('h3', {}, o.title), ...(o.host ? [h('div', {className: 'tz-guard-host'}, o.host)] : []),
    ...(o.reasons.length ? [h('ul', {}, ...o.reasons.map((r) => h('li', {}, r)))] : []), tx, btns,
    h('div', {className: 'tz-guard-hint'}, 'Himoyani o\'chirish: Toza sozlamalari → Xavfsizlik'));
  back.append(box);
  back.addEventListener('click', (e) => { if(e.target === back && !fresh()) close(); });
  document.addEventListener('keydown', esc, true);
  document.body.append(back);
  open = back;
  setTimeout(() => main.focus({preventScroll: true}), 30);
  return back;
}

// ---------------------------------------------------------------- fayllar

const docName = (d: any) => d?.file_name || (Array.isArray(d?.attributes) ? d.attributes.find((a: any) => a?._ === 'documentAttributeFilename')?.file_name : '') || '';

/** Fayl xavflimi (bir nechta bo'lsa — birortasi). */
function dangerDoc(doc: any, ext?: string) {
  const list = Array.isArray(doc) ? doc : [doc];
  for(const d of list) {
    if(!d) continue;
    const v = checkFile(docName(d), d.mime_type, list.length === 1 ? ext : undefined);
    if(v.danger) return {...v, name: docName(d)};
  }
  return null;
}

/** Fayl ogohlantirishi (APK/EXE). Yuklashni faqat «Ishonaman» bosilgandan keyin `proceed` boshlaydi. */
export function fileWarning(name: string, v: {app: boolean; ext: string; disguised: boolean}, proceed: (e: Event) => void) {
  const reasons = [v.app ? 'Bu — telefonga o\'rnatiladigan ilova (APK)' : `Bu — kompyuterda ishga tushadigan dastur (.${v.ext})`];
  if(v.disguised) reasons.push('Nomi rasm yoki hujjatga o\'xshatilgan, aslida ilova: firibgarlar usuli');
  return guardModal({danger: true, title: v.app ? 'Bu fayl — ilova (APK)' : 'Bu fayl — dastur', host: name, reasons,
    text: TXT.file, go: v.app ? 'Ishonaman, yuklab olish' : 'Ishonaman, yuklab olish', wait: 3000, onGo: proceed});
}

/**
 * tweb'dagi fayl yuklash shu yerdan o'tadi (patches/0009: wrappers/document.ts → load, chat menyusi → «Yuklab olish»).
 * true — Toza o'zi hal qildi (tweb hech narsa qilmasin). Avto-yuklash (e.isTrusted=false) jimgina to'xtatiladi.
 */
export function tozaFileGuard(doc: any, ext?: string, e?: Event, proceed?: (e: Event) => void): boolean {
  if(!fileOn()) return false;
  if(e && (e as any).tozaOk) return false;
  const v = dangerDoc(doc, ext);
  if(!v) return false;
  if(e && !e.isTrusted) return true;              // avtomatik yuklash: hech qachon
  if(!proceed) return true;
  fileWarning(v.name || ('fayl.' + v.ext), v, (ev) => { (ev as any).tozaOk = true; proceed(ev); });
  return true;
}

// ---------------------------------------------------------------- havolalar

const self = () => { try { return location.hostname; } catch{ return ''; } };
let origOpen: typeof window.open | null = null;
const reallyOpen = (url: string) => (origOpen || window.open).call(window, url, '_blank', 'noopener,noreferrer');

/** Havola tekshiruvi; fayl himoyasi o'chiq bo'lsa, faqat APK sababli ogohlantirish chiqmaydi. */
export function checkLink(href: string, text?: string): Verdict {
  const v = analyzeUrl(href, text, self());
  if(v.level === 'warn' && v.kind === 'file' && !fileOn() && v.reasons.length === 1) return {...v, level: 'ok', reasons: []};
  return v;
}

/** Havola oynasi. Bloklangani ochilmaydi; ogohlantirilgani — tasdiqdan keyin. */
export function linkWarning(v: Verdict, href: string, go: () => void = () => { reallyOpen(href); }) {
  if(v.level === 'block') {
    return guardModal({danger: true, title: 'Xavfli havola bloklandi', host: v.host, reasons: v.reasons, text: TXT.phish});
  }
  const file = v.kind === 'file';
  return guardModal({danger: file, title: file ? 'Havola ilova yuklab beradi' : 'Havolani ochishdan oldin tekshiring', host: v.host, reasons: v.reasons,
    text: file ? TXT.file : (TXT as any)[v.kind] || TXT.suspect, go: file ? 'Ishonaman, ochish' : 'Baribir ochish', wait: file ? 3000 : 1500, onGo: go});
}

function onAnchor(e: MouseEvent) {
  if(!linkOn() || (e.type === 'auxclick' && e.button !== 1)) return;
  const a = (e.target as Element)?.closest?.('a[href]') as HTMLAnchorElement | null;
  if(!a || a.closest('.tz-guard-back')) return;
  const href = a.getAttribute('href') || '';
  if(!href || href.startsWith('#')) return;
  const v = checkLink(a.href || href, a.textContent || '');
  if(v.level === 'ok') return;
  e.preventDefault();
  e.stopImmediatePropagation();
  linkWarning(v, a.href);
}

/** Chatdagi havolalarni belgilaydi (⛔ bloklangan, ⚠ shubhali). Har bir havola bir marta tekshiriladi. */
function markLinks(root: ParentNode = document) {
  if(!linkOn()) return;
  root.querySelectorAll<HTMLAnchorElement>('.bubble a[href]:not([data-tzg]), .tz-fd a[href]:not([data-tzg])').forEach((a) => {
    const v = checkLink(a.href, a.textContent || '');
    a.dataset.tzg = v.level;
    if(v.level !== 'ok') { a.classList.add('tz-gl-' + v.level); a.title = v.reasons[0] || ''; }
  });
}

let started = false;
/** Ilova ochilishi bilan (kechiktirmasdan) ulanadi: birinchi bosishdan oldin tayyor bo'lsin. */
export function startGuard() {
  if(started) return;
  started = true;
  css();
  const paint = () => {
    document.documentElement.classList.toggle('tz-fg', fileOn());
    document.documentElement.classList.toggle('tz-lg', linkOn());
  };
  paint();
  window.addEventListener(FEATURES_EVENT, () => { paint(); document.querySelectorAll('a[data-tzg]').forEach((a) => { a.removeAttribute('data-tzg'); a.classList.remove('tz-gl-block', 'tz-gl-warn'); }); markLinks(); });
  (window as any).tozaFileGuard = tozaFileGuard;
  window.addEventListener('click', onAnchor, true);
  window.addEventListener('auxclick', onAnchor, true);
  // window.open: tugmali havolalar, hikoya havolalari, tweb'ning safeWindowOpen va «Ochish» tasdig'i
  origOpen = window.open;
  window.open = function(url?: string | URL, target?: string, features?: string) {
    const s = url ? String(url) : '';
    if(s && linkOn()) {
      const v = checkLink(s);
      if(v.level !== 'ok') { linkWarning(v, s, () => { origOpen!.call(window, s, target ?? '_blank', features ?? 'noopener,noreferrer'); }); return null; }
    }
    return origOpen!.call(window, url as any, target, features);
  } as typeof window.open;
  let t = 0;
  const later = () => { if(t) return; t = window.setTimeout(() => { t = 0; markLinks(); }, 400); };
  new MutationObserver(later).observe(document.body, {childList: true, subtree: true});
  markLinks();
}
