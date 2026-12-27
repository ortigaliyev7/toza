// Jonli chat fonlari: Shafaq, To'lqin, Yulduzlar, Pufakchalar, Oqim va o'z rasmingiz. Har bir chatga alohida yoki hammasiga bitta.
// Faqat CSS (transform/opacity, GPU'da): ekran ko'rinmasa, batareya tejashda, «Harakatni kamaytirish»da yoki kuchsiz qurilmada
// harakat to'xtaydi (bitta kadr qoladi). Ranglar aksentdan (--primary-color). Sozlash: qulay-ui.ts → «Chat foni».
import {hotReloadGuard} from '@lib/solidjs/hotReloadGuardProvider';
import {currentTier} from './ds';
import {BG_DEF, bgAnimates, bgFor} from './qulay-core';
import type {BgPrefs, LiveBgId} from './qulay-core';

const LS = 'toza_bg', IMG = 'toza_bg_img';
export const BG_EVENT = 'toza-bg';
const ls = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch{ return null; } },
  set: (k: string, v: string | null) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); return true; } catch{ return false; } }
};
export function bgPrefs(): BgPrefs {
  try { const r = JSON.parse(ls.get(LS) || '{}') || {}; return {...BG_DEF, ...r, peers: {...(r.peers || {})}}; } catch{ return {...BG_DEF, peers: {}}; }
}
export function setBgPrefs(p: Partial<BgPrefs>) {
  ls.set(LS, JSON.stringify({...bgPrefs(), ...p}));
  window.dispatchEvent(new CustomEvent(BG_EVENT));
}
/** Bitta chat uchun fon (undefined — umumiyga qaytarish). */
export function setPeerBg(peerId: string, id: LiveBgId | undefined) {
  const p = bgPrefs();
  if(id === undefined) delete p.peers[peerId]; else p.peers[peerId] = id;
  setBgPrefs({peers: p.peers});
}
export const bgImage = () => ls.get(IMG);
/** Rasm (data URL, ~200 KB gacha). Joy yetmasa false. */
export function setBgImage(dataUrl: string | null): boolean {
  const ok = ls.set(IMG, dataUrl);
  window.dispatchEvent(new CustomEvent(BG_EVENT));
  return ok;
}

const CSS = `
.chat.tz-has-bg{isolation:isolate}
.tz-livebg{position:absolute;inset:0;z-index:-1;overflow:hidden;pointer-events:none;contain:strict;
  --a:var(--primary-color,#0A84FF);background:color-mix(in srgb,var(--a) 10%,#F4F6FA)}
html.night .tz-livebg{background:color-mix(in srgb,var(--a) 14%,#0E0F11)}
.tz-livebg *{position:absolute;will-change:transform}
.tz-livebg.paused *{animation-play-state:paused!important;will-change:auto}
/* Shafaq: uchta yumshoq rang dog'i suzadi */
.tz-livebg[data-bg=aurora] i{width:75vmax;height:75vmax;border-radius:50%;opacity:.55}
.tz-livebg[data-bg=aurora] i:nth-child(1){left:-25vmax;top:-30vmax;background:radial-gradient(closest-side,color-mix(in srgb,var(--a) 70%,#7CF),transparent);animation:tzbg-a1 22s ease-in-out infinite alternate}
.tz-livebg[data-bg=aurora] i:nth-child(2){right:-30vmax;top:10%;background:radial-gradient(closest-side,color-mix(in srgb,var(--a) 40%,#C6F),transparent);animation:tzbg-a2 27s ease-in-out infinite alternate}
.tz-livebg[data-bg=aurora] i:nth-child(3){left:5%;bottom:-40vmax;background:radial-gradient(closest-side,color-mix(in srgb,var(--a) 50%,#5FD),transparent);animation:tzbg-a3 31s ease-in-out infinite alternate}
@keyframes tzbg-a1{to{transform:translate(18vmax,14vmax) scale(1.15)}}
@keyframes tzbg-a2{to{transform:translate(-16vmax,-10vmax) scale(.9)}}
@keyframes tzbg-a3{to{transform:translate(10vmax,-16vmax) scale(1.1)}}
/* To'lqin: pastda aylanadigan katta yumaloq shakllar */
.tz-livebg[data-bg=waves] i{left:50%;width:240vmax;height:240vmax;margin-left:-120vmax;top:62%;border-radius:43%;background:color-mix(in srgb,var(--a) 22%,transparent);animation:tzbg-w 26s linear infinite}
.tz-livebg[data-bg=waves] i:nth-child(2){top:68%;border-radius:40%;background:color-mix(in srgb,var(--a) 16%,transparent);animation-duration:34s;animation-direction:reverse}
.tz-livebg[data-bg=waves] i:nth-child(3){top:75%;border-radius:45%;background:color-mix(in srgb,var(--a) 12%,transparent);animation-duration:41s}
@keyframes tzbg-w{to{transform:rotate(360deg)}}
/* Yulduzlar: miltillovchi nuqtalar, sekin siljiydi */
.tz-livebg[data-bg=stars]{background:linear-gradient(180deg,color-mix(in srgb,var(--a) 22%,#0B1020),#06070B)}
.tz-livebg[data-bg=stars] i{inset:-50% 0 0 0;background-image:radial-gradient(1.5px 1.5px at 20px 30px,#fff,transparent),radial-gradient(1px 1px at 90px 120px,#fff,transparent),radial-gradient(1.5px 1.5px at 160px 60px,#dfe8ff,transparent),radial-gradient(1px 1px at 230px 170px,#fff,transparent),radial-gradient(2px 2px at 300px 90px,color-mix(in srgb,var(--a) 50%,#fff),transparent);background-size:340px 220px;animation:tzbg-s 60s linear infinite,tzbg-tw 4s ease-in-out infinite alternate}
.tz-livebg[data-bg=stars] i:nth-child(2){background-size:260px 300px;opacity:.6;animation-duration:90s,5.5s;animation-delay:0s,-2s}
@keyframes tzbg-s{to{transform:translateY(33%)}}
@keyframes tzbg-tw{from{opacity:.45}to{opacity:1}}
/* Pufakchalar: pastdan ko'tariladi */
.tz-livebg[data-bg=bubbles] i{bottom:-80px;width:var(--s);height:var(--s);left:var(--x);border-radius:50%;background:radial-gradient(circle at 30% 30%,rgba(255,255,255,.55),color-mix(in srgb,var(--a) 35%,transparent) 60%);animation:tzbg-b var(--d) linear infinite;animation-delay:var(--w)}
@keyframes tzbg-b{from{transform:translate3d(0,0,0)}50%{transform:translate3d(18px,-60vh,0)}to{transform:translate3d(-12px,-125vh,0)}}
/* Oqim: katta gradient sekin aylanadi */
.tz-livebg[data-bg=flow] i{inset:-50%;background:conic-gradient(from 0deg,color-mix(in srgb,var(--a) 35%,#fff0),color-mix(in srgb,var(--a) 10%,#6CF3),color-mix(in srgb,var(--a) 30%,#F7A3),color-mix(in srgb,var(--a) 35%,#fff0));animation:tzbg-f 40s linear infinite}
@keyframes tzbg-f{to{transform:rotate(360deg)}}
/* O'z rasmi: sekin yaqinlashib-uzoqlashadi */
.tz-livebg[data-bg=image] i{inset:-4%;background-size:cover;background-position:center;animation:tzbg-k 30s ease-in-out infinite alternate}
@keyframes tzbg-k{to{transform:scale(1.08) translate(-1.5%,1%)}}
@media (prefers-reduced-motion:reduce){.tz-livebg *{animation:none!important}}
`;

function markup(id: LiveBgId): string {
  if(id === 'aurora' || id === 'waves') return '<i></i><i></i><i></i>';
  if(id === 'stars') return '<i></i><i></i>';
  if(id === 'flow' || id === 'image') return '<i></i>';
  if(id === 'bubbles') {
    let s = '';
    for(let k = 0; k < 10; k++) {
      const size = 14 + ((k * 37) % 40), x = (k * 97) % 100, d = 14 + ((k * 13) % 12), w = -((k * 29) % 20);
      s += `<i style="--s:${size}px;--x:${x}%;--d:${d}s;--w:${w}s"></i>`;
    }
    return s;
  }
  return '';
}

/** Fon qatlamini yasaydi (sozlamalardagi namunalar ham shuni ishlatadi). */
export function bgLayer(id: LiveBgId, animate = true): HTMLElement {
  ensureCss();
  const el = document.createElement('div');
  el.className = 'tz-livebg' + (animate ? '' : ' paused');
  el.dataset.bg = id;
  el.innerHTML = markup(id);
  if(id === 'image') { const img = bgImage(); const i = el.firstElementChild as HTMLElement | null; if(img && i) i.style.backgroundImage = `url("${img}")`; }
  return el;
}
function ensureCss() {
  if(document.getElementById('tz-livebg-style')) return;
  const s = document.createElement('style'); s.id = 'tz-livebg-style'; s.textContent = CSS; document.head.append(s);
}

const g = () => hotReloadGuard as any;
const saver = () => document.documentElement.classList.contains('tz-saver');
function animating() { return bgAnimates({hidden: document.hidden, saver: saver(), tier: currentTier()}); }

/** Ochiq chatga fonni qo'yadi yoki olib tashlaydi. */
export function applyLiveBg() {
  const chat = g().appImManager?.chat;
  const box: HTMLElement | undefined = chat?.container;
  if(!box) return;
  const id = bgFor(bgPrefs(), chat.peerId, !!bgImage());
  let layer = box.querySelector<HTMLElement>(':scope > .tz-livebg');
  if(id === 'none') { layer?.remove(); box.classList.remove('tz-has-bg'); return; }
  if(!layer || layer.dataset.bg !== id || (id === 'image' && layer.dataset.img !== String(bgImage()?.length))) {
    layer?.remove();
    layer = bgLayer(id, animating());
    if(id === 'image') layer.dataset.img = String(bgImage()?.length);
    box.prepend(layer);
  }
  box.classList.add('tz-has-bg');
  layer.classList.toggle('paused', !animating());
}
/** Boshqa ochiq qolgan chat oynalaridagi fonlarni ham to'xtatish/yurgizish. */
function syncPause() {
  const run = animating();
  document.querySelectorAll<HTMLElement>('.tz-livebg').forEach((l) => { if(l.closest('.chat')) l.classList.toggle('paused', !run || !l.closest('.chat.active')); });
}

let started = false;
export function startLiveBg() {
  if(started) return;
  started = true;
  const re = () => { try { applyLiveBg(); syncPause(); } catch{ /* fon muhim emas */ } };
  let n = 0;
  const t = window.setInterval(() => {
    const im = g().appImManager;
    if(im?.addEventListener) { clearInterval(t); im.addEventListener('peer_changed', () => setTimeout(re, 0)); re(); } else if(++n > 40) clearInterval(t);
  }, 500);
  window.addEventListener(BG_EVENT, re);
  window.addEventListener('toza-saver', re);
  document.addEventListener('visibilitychange', syncPause);
  new MutationObserver(syncPause).observe(document.documentElement, {attributes: true, attributeFilter: ['class']});
}
