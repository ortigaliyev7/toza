// Video yuklanishi ko'rinib tursin: ko'rish oynasida (media viewer) video ustida «Yuklandi 37%» yozuvi,
// ijro kutib qolsa «Yuklanmoqda… 37%», oqim qotib qolsa — «Qayta urinish». Video to'liq yuklanishini kutmaydi:
// tweb oqimi (Service Worker, stream/) bilan yuklangan qismi darrov ijro etiladi, qolgani orqada yuklanadi.
// Yuklash halqasidagi foiz va hajm (rasm, fayl, oqimsiz video) — patches/0009 (data-tz-pct) va shu fayldagi CSS.
// Mantiq: vidload-core.ts.
import {aheadSec, chipState, isStalled, loadedFraction, rangesOf} from './vidload-core';

const CSS = `
.tz-vl{position:absolute;left:50%;top:max(12px,env(safe-area-inset-top));transform:translateX(-50%);z-index:5;display:flex;align-items:center;gap:8px;
  padding:5px 12px;border-radius:999px;background:rgba(0,0,0,.55);color:#fff;font:500 13px/18px system-ui,-apple-system,sans-serif;
  pointer-events:none;opacity:0;transition:opacity .2s;white-space:nowrap;-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}
.tz-vl.on{opacity:1}
.tz-vl i{display:block;width:56px;height:4px;border-radius:2px;background:rgba(255,255,255,.3);overflow:hidden}
.tz-vl i b{display:block;height:100%;background:#2dd4bf;transition:width .3s}
.tz-vl button{pointer-events:auto;border:0;border-radius:999px;padding:2px 10px;background:#2dd4bf;color:#06302b;font:600 12px/18px system-ui,sans-serif;cursor:pointer}
.preloader-container[data-tz-pct]::after{content:attr(data-tz-pct);position:absolute;top:calc(100% + 6px);left:50%;transform:translateX(-50%);
  padding:2px 8px;border-radius:999px;background:rgba(0,0,0,.55);color:#fff;font:500 12px/16px system-ui,-apple-system,sans-serif;white-space:nowrap;pointer-events:none}
.document .preloader-container[data-tz-pct]::after,.audio .preloader-container[data-tz-pct]::after{content:none}
`;

type St = {chip: HTMLElement; waitingSince: number; lastGrowth: number; lastFrac: number; raf: number; tries: number};
const states = new WeakMap<HTMLVideoElement, St>();

const inViewer = (v: HTMLVideoElement) => !!v.closest('.media-viewer-whole .ckin__player, .ckin__player.ckin__fullscreen');   // GIF'larda pleyer yo'q
const isStream = (v: HTMLVideoElement) => /(^|\/)stream\//.test(v.currentSrc || v.src || '');

function style() {
  if(document.getElementById('tz-vl-style')) return;
  const s = document.createElement('style'); s.id = 'tz-vl-style'; s.textContent = CSS; document.head.append(s);
}

function stateOf(v: HTMLVideoElement): St | null {
  let st = states.get(v);
  if(st && st.chip.isConnected) return st;
  const host = v.closest<HTMLElement>('.ckin__player') || v.parentElement;
  if(!host) return null;
  const chip = document.createElement('div');
  chip.className = 'tz-vl'; chip.setAttribute('role', 'status'); chip.setAttribute('aria-live', 'polite');
  host.append(chip);
  st = {chip, waitingSince: st?.waitingSince || 0, lastGrowth: Date.now(), lastFrac: 0, raf: 0, tries: st?.tries || 0};
  states.set(v, st);
  return st;
}

/** Oqim qotsa: shu joydan qayta so'rash (manzil o'sha, Service Worker keshdagi bo'laklarni qayta yuklamaydi). */
function retry(v: HTMLVideoElement, st: St) {
  const t = v.currentTime, src = v.currentSrc || v.src, wasPlaying = !v.paused || st.waitingSince > 0;
  if(!src || src.startsWith('blob:')) return;
  st.tries++; st.waitingSince = Date.now(); st.lastGrowth = Date.now();
  v.src = src;
  v.addEventListener('loadedmetadata', () => { try { v.currentTime = t; } catch{ /* hali emas */ } if(wasPlaying) v.play().catch((): void => undefined); }, {once: true});
  v.load();
}

function paint(v: HTMLVideoElement) {
  const st = stateOf(v);
  if(!st) return;
  st.raf = 0;
  const r = rangesOf(v.buffered), frac = loadedFraction(r, v.duration), now = Date.now();
  if(frac > st.lastFrac + 0.001) { st.lastFrac = frac; st.lastGrowth = now; }
  const s = chipState({fraction: frac, waiting: st.waitingSince > 0, ahead: aheadSec(r, v.currentTime), paused: v.paused});
  st.chip.classList.toggle('on', s.show && (isFinite(v.duration) || s.waiting));
  if(!s.show) { st.chip.replaceChildren(); return; }
  const bar = document.createElement('i'), fill = document.createElement('b');
  fill.style.width = `${Math.round(frac * 100)}%`; bar.append(fill);
  const kids: Node[] = [document.createTextNode(s.text), bar];
  if(s.waiting && isStream(v) && isStalled({waitingSince: st.waitingSince, lastGrowth: st.lastGrowth, now})) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Qayta urinish';
    b.addEventListener('click', (e) => { e.stopPropagation(); retry(v, st); paint(v); });
    ['pointerdown', 'touchstart', 'mousedown'].forEach((ev) => b.addEventListener(ev, (e) => e.stopPropagation(), {passive: true}));
    kids.push(b);
  }
  st.chip.replaceChildren(...kids);
}
const schedule = (v: HTMLVideoElement) => { const st = stateOf(v); if(st && !st.raf) st.raf = requestAnimationFrame(() => paint(v)); };

let started = false;
export function startVidLoad() {
  if(started) return;
  started = true;
  style();
  const on = (type: string, fn: (v: HTMLVideoElement, st: St) => void) => document.addEventListener(type, (e) => {
    const v = e.target;
    if(!(v instanceof HTMLVideoElement) || !inViewer(v)) return;
    const st = stateOf(v);
    if(st) { fn(v, st); schedule(v); }
  }, true);
  on('loadedmetadata', () => undefined);
  on('progress', () => undefined);
  on('timeupdate', (v, st) => { if(st.waitingSince && v.readyState >= 3) st.waitingSince = 0; });
  on('waiting', (_v, st) => { if(!st.waitingSince) { st.waitingSince = Date.now(); st.lastGrowth = Date.now(); } });
  on('playing', (_v, st) => { st.waitingSince = 0; });
  on('canplay', (_v, st) => { st.waitingSince = 0; });
  on('seeking', (_v, st) => { st.waitingSince = Date.now(); st.lastGrowth = Date.now(); });
  on('seeked', (v, st) => { if(v.readyState >= 3) st.waitingSince = 0; });
  // kutish paytida «progress» kelmasligi mumkin (oqim qotgan): har soniyada yozuvni yangilaymiz
  window.setInterval(() => {
    document.querySelectorAll<HTMLVideoElement>('.ckin__player video').forEach((v) => { const st = states.get(v); if(st?.waitingSince) schedule(v); });
  }, 1000);
}
