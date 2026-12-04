// Qo'ng'iroqni kuchaytirish (1:1 qo'ng'iroqlar, tweb CallInstance ustida, tweb kodiga tegmasdan):
//  - aloqa sifati ko'rsatkichi: qo'ng'iroq oynasida «Aloqa: Yaxshi · 80 ms» (feature `callinfo`);
//  - video sifatini avtomatik pasaytirish: aloqa zaiflashsa o'z videomiz o'lchami/kadr tezligi/bitreyti kamayadi (feature `calladapt`);
//  - video qotsa ovozga o'tish: aloqa juda zaif yoki kelayotgan video qotib qolsa o'z kameramiz o'chadi, qo'ng'iroq uzilmaydi;
//    aloqa tiklansa «Videoni qaytarish» taklif qilinadi (feature `callaudio`);
//  - «Toza rejimi» tugmasi (qo'ng'iroq oynasida): kelayotgan videoni tiniqlashtiradi (keskinlik, kontrast, rang) va o'z
//    videomizni yuqori sifatda yuboradi (o'lcham kichraymaydi, aloqa zaiflashsa kadr tezligi kamayadi). Tanlov eslab qolinadi.
// O'lchov: RTCPeerConnection.getStats() har soniyada (tweb'ning o'zi ham shunday qiladi, signal ustunlari uchun).
import callsController from '@lib/calls/callsController';
import CALL_STATE from '@lib/calls/callState';
import {featureOn} from './features';
import {FallbackTracker, FreezeDetector, TIER_LABEL, TierSmoother, sharpCap, tierOf, tooHeavy, videoCap} from './net-core';
import type {Sample, Tier, VideoCap} from './net-core';

const CSS = `
.tz-callq{display:inline-flex;align-items:center;gap:6px;margin:8px auto 0;padding:5px 12px;border-radius:14px;background:rgba(0,0,0,.28);color:#fff;font:600 13px/1.2 var(--font-regular,system-ui,sans-serif);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);pointer-events:none;max-width:calc(100% - 24px)}
.tz-callq i{width:8px;height:8px;border-radius:50%;flex:none;background:#4cd964}
.tz-callq[data-t=ok] i{background:#a8e05f}.tz-callq[data-t=weak] i{background:#ffb02e}.tz-callq[data-t=bad] i{background:#ff5b5b}
.tz-callq-wrap{display:flex;flex-direction:column;align-items:center;gap:6px;width:100%}
.tz-callfb{display:flex;align-items:center;gap:10px;padding:8px 8px 8px 14px;border-radius:16px;background:rgba(0,0,0,.45);color:#fff;font:500 13px/1.3 var(--font-regular,system-ui,sans-serif);max-width:calc(100% - 24px)}
.tz-callfb button{border:0;border-radius:12px;padding:7px 12px;background:#fff;color:#000;font:700 13px/1 var(--font-regular,system-ui,sans-serif);cursor:pointer;flex:none}
.tz-callfb button.tz-x{background:transparent;color:#fff;padding:7px}
.tz-callsharp{pointer-events:auto;border:1px solid rgba(255,255,255,.35);border-radius:16px;padding:6px 14px;background:rgba(0,0,0,.35);color:#fff;font:600 13px/1.2 var(--font-regular,system-ui,sans-serif);cursor:pointer;backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}
.tz-callsharp.on{background:#0d9488;border-color:#0d9488}
html.tz-sharp .popup-call video.tz-remote{filter:url(#tz-sharpen) contrast(1.06) saturate(1.12) brightness(1.02)}
html.tz-sharp.tz-sharp-lite .popup-call video.tz-remote{filter:contrast(1.08) saturate(1.15) brightness(1.02)}
`;
function ensureCss() {
  if(document.getElementById('tz-calls-css')) return;
  const s = document.createElement('style'); s.id = 'tz-calls-css'; s.textContent = CSS; document.head.append(s);
}

// ---------------------------------------------------------------- Toza rejimi (tiniq video)
const LS_SHARP = 'toza_callsharp';
const sharpOn = () => { try { return localStorage.getItem(LS_SHARP) === '1'; } catch{ return false; } };
function ensureFilter() {
  if(document.getElementById('tz-sharpen')) return;
  // keskinlashtirish (unsharp): markaziy nuqta kuchaytiriladi, qo'shnilari ayiriladi — xira chegaralar aniqlashadi
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('width', '0'); svg.setAttribute('height', '0'); svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('style', 'position:absolute;width:0;height:0');
  svg.innerHTML = '<filter id="tz-sharpen" color-interpolation-filters="sRGB"><feConvolveMatrix order="3" preserveAlpha="true" kernelMatrix="0 -0.35 0 -0.35 2.4 -0.35 0 -0.35 0"/></filter>';
  document.body.append(svg);
}
let perfRaf = 0;
/** Filtr yoqilganda kadrlar silliq chizilayotganini kuzatamiz; telefon qiynalsa — faqat yengil (kontrast/rang) rejim. */
function watchPerf() {
  cancelAnimationFrame(perfRaf);
  const gaps: number[] = [];
  let last = performance.now();
  const tick = (now: number) => {
    gaps.push(now - last); last = now;
    if(gaps.length > 90) gaps.shift();
    if(!document.documentElement.classList.contains('tz-sharp')) return;
    if(!document.hidden && tooHeavy(gaps)) { document.documentElement.classList.add('tz-sharp-lite'); return; }
    perfRaf = requestAnimationFrame(tick);
  };
  perfRaf = requestAnimationFrame(tick);
}
function paintSharp() {
  const on = sharpOn();
  const root = document.documentElement;
  root.classList.toggle('tz-sharp', on);
  if(on) { ensureFilter(); root.classList.remove('tz-sharp-lite'); watchPerf(); } else root.classList.remove('tz-sharp-lite');
}
/** Kelayotgan (suhbatdosh) videoni belgilaymiz: o'z kameramiz va ekran ulashish tiniqlashtirilmaydi. */
function markRemote(call: any) {
  const own = [call.p2p?.senders?.video?.track, call.p2p?.senders?.presentation?.track].filter(Boolean);
  document.querySelectorAll<HTMLVideoElement>('.popup-call video').forEach((v) => {
    const t = (v.srcObject as MediaStream | null)?.getVideoTracks?.()[0];
    v.classList.toggle('tz-remote', !!t && !own.includes(t));
  });
}

type Watch = {timer: number; prev?: {lost: number; recv: number}; smooth: TierSmoother; fb: FallbackTracker; frz: FreezeDetector; cap: VideoCap; capKey: string; chip?: HTMLElement; banner?: HTMLElement; btn?: HTMLButtonElement; hd?: MediaStreamTrack};
const watched = new WeakMap<object, Watch>();

async function sample(pc: RTCPeerConnection, w: Watch): Promise<Sample & {frames?: number}> {
  const st = await pc.getStats();
  let pairId = '', kbps: number | undefined, rtt: number | undefined, frames: number | undefined, lost = 0, recv = 0;
  st.forEach((r: any) => { if(r.type === 'transport' && r.selectedCandidatePairId) pairId = r.selectedCandidatePairId; });
  st.forEach((r: any) => {
    if(r.type === 'candidate-pair' && (pairId ? r.id === pairId : (r.nominated && r.state === 'succeeded'))) {
      if(typeof r.availableOutgoingBitrate === 'number') kbps = r.availableOutgoingBitrate / 1000;
      if(typeof r.currentRoundTripTime === 'number') rtt = r.currentRoundTripTime * 1000;
    }
    if(r.type === 'inbound-rtp') {
      lost += Math.max(0, r.packetsLost || 0); recv += r.packetsReceived || 0;
      if(r.kind === 'video' && typeof r.framesDecoded === 'number') frames = (frames || 0) + r.framesDecoded;
    }
  });
  let loss: number | undefined;
  if(w.prev) { const dl = lost - w.prev.lost, dr = recv - w.prev.recv; if(dl + dr > 20) loss = (dl / (dl + dr)) * 100; }
  w.prev = {lost, recv};
  return {kbps, rtt, loss, frames};
}

async function applyCap(call: any, w: Watch, cap: VideoCap) {
  const sender: RTCRtpSender | undefined = call.p2p?.senders?.video;
  const sharp = sharpOn();
  const key = JSON.stringify(cap) + sharp;
  // Toza rejimi: kamerani HD so'raymiz (har bir kamera uchun bir marta) va tasvirni «batafsil» deb belgilaymiz
  const track = sender?.track;
  if(sharp && track && track.enabled && w.hd !== track) {
    w.hd = track;
    try { (track as any).contentHint = 'detail'; } catch{ /* eski brauzer */ }
    track.applyConstraints({width: {ideal: 1280}, height: {ideal: 720}, frameRate: {ideal: 30}}).catch((): void => undefined);
  }
  if(!sender?.track?.enabled) { w.capKey = ''; return; }
  if(key === w.capKey) return;
  try {
    const p = sender.getParameters();
    const e = p.encodings?.[0];
    if(!e) return;
    if(cap) { e.maxBitrate = cap.maxBitrate; e.scaleResolutionDownBy = cap.scaleResolutionDownBy; e.maxFramerate = cap.maxFramerate; } else { delete e.maxBitrate; e.scaleResolutionDownBy = 1; delete e.maxFramerate; }
    (p as any).degradationPreference = sharp ? 'maintain-resolution' : 'balanced';
    // ba'zi brauzerlar degradationPreference'ni qabul qilmaydi: unda usiz qo'llaymiz
    try { await sender.setParameters(p); } catch{ delete (p as any).degradationPreference; await sender.setParameters(p); }
    w.capKey = key;
  } catch{ /* parametrlar band yoki qo'llab-quvvatlanmaydi: keyingi soniyada yana urinamiz */ }
}

function popupInfo(): HTMLElement | null {
  const pop = document.querySelector('.popup-call');
  return (pop?.querySelector('.call-info') || pop?.querySelector('.call-subtitle')?.parentElement || null) as HTMLElement | null;
}
function wrapOf(): HTMLElement | null {
  const info = popupInfo();
  if(!info) return null;
  let wrap = info.querySelector<HTMLElement>(':scope > .tz-callq-wrap');
  if(!wrap) { wrap = document.createElement('div'); wrap.className = 'tz-callq-wrap'; info.append(wrap); }
  return wrap;
}

function paintChip(w: Watch, t: Tier, s: Sample) {
  if(!featureOn('callinfo')) { w.chip?.remove(); return; }
  const wrap = wrapOf();
  if(!wrap) return;
  if(!w.chip || !w.chip.isConnected) { w.chip = document.createElement('div'); w.chip.className = 'tz-callq'; w.chip.setAttribute('role', 'status'); wrap.prepend(w.chip); }
  const parts = [`Aloqa: ${TIER_LABEL[t]}`];
  if(s.rtt !== undefined) parts.push(`${Math.round(s.rtt)} ms`);
  if(sharpOn()) parts.push('Toza rejimi'); else if(w.cap) parts.push('video pasaytirildi');
  w.chip.dataset.t = t;
  w.chip.replaceChildren(document.createElement('i'), parts.join(' · '));
}

function paintButton(call: any, w: Watch) {
  const wrap = wrapOf();
  if(!wrap) return;
  if(!w.btn || !w.btn.isConnected) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'tz-callsharp';
    b.title = 'Suhbatdosh videosini tiniqlashtiradi va sizning videongizni yuqori sifatda yuboradi';
    b.onclick = (e) => {
      e.stopPropagation();
      try { localStorage.setItem(LS_SHARP, sharpOn() ? '0' : '1'); } catch{ /* xotira yopiq */ }
      paintSharp(); w.capKey = ''; paintButton(call, w);
      applyCap(call, w, w.cap).catch((): void => undefined);
    };
    w.btn = b;
    wrap.prepend(b);
  }
  const on = sharpOn();
  w.btn.classList.toggle('on', on);
  w.btn.setAttribute('aria-pressed', String(on));
  w.btn.textContent = on ? '✨ Toza rejimi: yoqilgan' : '✨ Toza rejimi (tiniq video)';
}

function showBanner(w: Watch, text: string, action?: [string, () => void]) {
  w.banner?.remove();
  const wrap = wrapOf();
  if(!wrap) return;
  const b = document.createElement('div'); b.className = 'tz-callfb'; b.setAttribute('role', 'status');
  b.append(document.createElement('span'));
  (b.firstChild as HTMLElement).textContent = text;
  if(action) { const x = document.createElement('button'); x.type = 'button'; x.textContent = action[0]; x.onclick = () => { b.remove(); action[1](); }; b.append(x); }
  const c = document.createElement('button'); c.type = 'button'; c.className = 'tz-x'; c.textContent = '✕'; c.setAttribute('aria-label', 'Yopish'); c.onclick = () => b.remove(); b.append(c);
  wrap.append(b);
  w.banner = b;
  window.setTimeout(() => { if(w.banner === b && !action) b.remove(); }, 8000);
}

function stop(call: any) {
  const w = watched.get(call);
  if(!w) return;
  clearInterval(w.timer); w.chip?.remove(); w.banner?.remove(); w.btn?.remove();
  document.documentElement.classList.remove('tz-sharp', 'tz-sharp-lite');
  watched.delete(call);
}

function watch(call: any) {
  if(watched.has(call) || call.isGroupCall) return;
  const w: Watch = {timer: 0, smooth: new TierSmoother(), fb: new FallbackTracker(), frz: new FreezeDetector(), cap: null, capKey: ''};
  watched.set(call, w);
  paintSharp();
  let busy = false;
  w.timer = window.setInterval(async() => {
    const pc: RTCPeerConnection | undefined = call.p2p?.connection;
    if(call.connectionState === CALL_STATE.CLOSED) { stop(call); return; }
    try { paintButton(call, w); markRemote(call); } catch{ /* oyna hali chizilmagan */ }
    if(!pc || call.connectionState !== CALL_STATE.CONNECTED || busy) return;
    busy = true;
    try {
      const s = await sample(pc, w);
      const t = w.smooth.push(tierOf(s));
      const remoteVideo = call.p2p?.remoteMediaState?.videoState === 'active';
      const frozen = w.frz.push(s.frames, remoteVideo);
      w.cap = sharpOn() ? sharpCap(t) : featureOn('calladapt') ? videoCap(t) : null;
      await applyCap(call, w, w.cap);
      paintChip(w, t, s);
      if(featureOn('callaudio')) {
        const act = w.fb.push(t, frozen, !!call.isSharingVideo);
        if(act === 'toAudio') {
          await call.toggleVideoSharing?.();
          showBanner(w, frozen ? 'Video qotib qoldi: kamerangiz o\'chirildi, ovoz davom etmoqda.' : 'Aloqa juda zaif: kamerangiz o\'chirildi, ovoz davom etmoqda.');
        } else if(act === 'backToVideo') {
          showBanner(w, 'Aloqa yaxshilandi.', ['Videoni qaytarish', () => { call.toggleVideoSharing?.(); }]);
        }
      }
    } catch{ /* o'lchab bo'lmadi */ } finally { busy = false; }
  }, 1000);
}

let started = false;
export function startCallBoost() {
  if(started) return;
  started = true;
  ensureCss();
  try {
    (callsController as any).addEventListener('instance', ({instance}: any) => watch(instance));
    const cur = (callsController as any).currentCall;
    if(cur) watch(cur);
  } catch{ /* qo'ng'iroqlar qo'llab-quvvatlanmaydi */ }
}
