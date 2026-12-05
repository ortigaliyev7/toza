// G'ayrioddiy, lekin ma'noli animatsiyalar (dizayn tizimining bir qismi, ds.ts ishga tushiradi):
//  - xabar o'chirilsa: «chang bo'lib sochilish» — xabar buziladi (SVG shovqin), zarrachalar shamolda uchib ketadi;
//  - chat o'chirilsa: chatlar ro'yxatidagi qator ham shunday sochiladi;
//  - ovozli xabar yuborilsa: tugmadan to'lqin halqalari va ovoz «kapsulasi» chat tomon uchib ketadi;
//  - yozuv bekor qilinsa: mikrofon sakrab, aylanib, chiqib kelgan savatchaga tushadi, qopqoq yopiladi.
// tweb'ning o'z mantig'i o'zgarmaydi: o'chirishda tweb xabarni `.bubbles-remover` ga ko'chirib so'ndiradi, biz shuni kuzatamiz;
// ovozda ChatRecording'ning ochiq usullarini (handleSendButtonClick / onCancelRecordClick) o'raymiz.
// Reduce Motion yoki Telegram'da animatsiyalar o'chiq bo'lsa (tz-m-off) hech narsa qo'shilmaydi; kuchsiz qurilmada yengil.
import rootScope from '@lib/rootScope';
import {hotReloadGuard} from '@lib/solidjs/hotReloadGuardProvider';
import {haptic} from './ds';
import {icon} from './icons';

const html = () => document.documentElement;
const tier = (): 'full' | 'lite' | 'off' => {
  const c = html().classList;
  if(!c.contains('tz-ds') || c.contains('tz-m-off') || !document.body?.classList.contains('animation-level-2')) return 'off';
  return c.contains('tz-m-lite') ? 'lite' : 'full';
};
const VIS = (r: DOMRect) => r.width > 4 && r.height > 4 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;

// ---------------------------------------------------------------- zarrachalar (bitta umumiy kanvas)
type P = {x: number; y: number; vx: number; vy: number; s: number; c: string; d: number; life: number; t: number; hold: boolean};
let cv: HTMLCanvasElement | null = null, ctx: CanvasRenderingContext2D | null = null, parts: P[] = [], raf = 0, last = 0;
function canvas() {
  if(cv?.isConnected) return;
  cv = document.createElement('canvas');
  cv.className = 'tz-fx-canvas'; cv.setAttribute('aria-hidden', 'true');
  document.body.append(cv);
  ctx = cv.getContext('2d');
  size();
}
function size() {
  if(!cv) return;
  const dpr = Math.min(2, devicePixelRatio || 1);
  cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
  ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
}
function tick(now: number) {
  const dt = Math.min(40, now - (last || now)); last = now;
  if(!ctx || !cv) return;
  ctx.clearRect(0, 0, innerWidth, innerHeight);
  parts = parts.filter((p) => p.t < p.life + p.d);
  for(const p of parts) {
    p.t += dt;
    if(p.t < p.d) { if(p.hold) { ctx.globalAlpha = 1; ctx.fillStyle = p.c; ctx.fillRect(p.x, p.y, p.s, p.s); } continue; }
    const k = dt / 16;
    p.vx += 0.06 * k; p.vy -= 0.035 * k;                    // shamol o'ngga va yuqoriga
    p.x += p.vx * k; p.y += p.vy * k;
    const a = 1 - (p.t - p.d) / p.life;
    ctx.globalAlpha = Math.max(0, a * a);
    ctx.fillStyle = p.c;
    ctx.fillRect(p.x, p.y, p.s * (0.6 + a * 0.4), p.s * (0.6 + a * 0.4));
  }
  ctx.globalAlpha = 1;
  if(parts.length) raf = requestAnimationFrame(tick);
  else { raf = 0; last = 0; cv.remove(); cv = null; ctx = null; }
}
/** To'rtburchakni zarrachalarga aylantiradi: chapdan o'ngga to'lqin bo'lib ko'tariladi.
 *  hold: element yo'q bo'lsa zarrachalar uchguncha joyida turadi (o'rnini bosadi); element bo'lsa u o'zi chapdan o'chib boradi. */
const SWEEP = 260;
function dust(r: DOMRect, colors: string[], lite: boolean, hold = false) {
  if(!VIS(r)) return;
  canvas();
  const max = lite ? 90 : 320;
  const step = Math.max(3, Math.sqrt((r.width * r.height) / max));
  for(let y = r.top; y < r.bottom; y += step) {
    for(let x = r.left; x < r.right; x += step) {
      if(Math.random() < 0.15) continue;
      const rel = (x - r.left) / Math.max(1, r.width);
      parts.push({
        x: x + Math.random() * step, y: y + Math.random() * step,
        vx: (Math.random() - 0.3) * 1.6, vy: (Math.random() - 0.6) * 1.6,
        s: Math.max(1.5, step * (0.45 + Math.random() * 0.35)),
        c: colors[(Math.random() * colors.length) | 0],
        d: rel * (SWEEP - 40) + Math.random() * 40, life: 420 + Math.random() * 320, t: 0, hold
      });
    }
  }
  if(!raf) raf = requestAnimationFrame(tick);
}
const solid = (c: string) => !!c && c !== 'transparent' && !/rgba\([^)]*,\s*0\)$/.test(c);
function colorsOf(el: HTMLElement): string[] {
  const out: string[] = [];
  const body = el.querySelector<HTMLElement>('.bubble-content, .tz-fx-bg') || el;
  const cs = getComputedStyle(body);
  if(solid(cs.backgroundColor)) out.push(cs.backgroundColor, cs.backgroundColor);
  const tx = getComputedStyle(el.querySelector<HTMLElement>('.message, .translatable-message, .dialog-tx, b') || el).color;
  if(solid(tx)) out.push(tx);
  el.querySelectorAll<HTMLElement>('.avatar').forEach((a) => { const c = getComputedStyle(a).backgroundColor; if(solid(c)) out.push(c); });
  if(!out.length) out.push(getComputedStyle(html()).getPropertyValue('--secondary-text-color').trim() || '#8e8e93');
  return out;
}

// ---------------------------------------------------------------- SVG shovqin filtri (xabar «buziladi»)
let filterScale: SVGFEDisplacementMapElement | null = null;
function ensureFilter() {
  if(filterScale?.isConnected) return;
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('width', '0'); svg.setAttribute('height', '0'); svg.setAttribute('aria-hidden', 'true');
  svg.style.cssText = 'position:absolute;width:0;height:0;pointer-events:none';
  svg.innerHTML = '<filter id="tz-dust-f" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="7" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="0" xChannelSelector="R" yChannelSelector="G"/></filter>';
  document.body.append(svg);
  filterScale = svg.querySelector('feDisplacementMap');
}
let fStart = 0, fRaf = 0;
function bumpFilter() {
  fStart = performance.now();
  if(fRaf) return;
  const step = (t: number) => {
    const p = Math.min(1, (t - fStart) / 300);
    filterScale?.setAttribute('scale', String(Math.round(48 * p * p)));
    fRaf = p < 1 ? requestAnimationFrame(step) : 0;
  };
  fRaf = requestAnimationFrame(step);
}
/** Element sochiladi (tweb uni o'zi olib tashlaydi). */
export function disintegrate(el: HTMLElement, rect = el.getBoundingClientRect()) {
  const t = tier();
  if(t === 'off' || el.classList.contains('tz-dusting')) return;
  const colors = colorsOf(el);
  el.classList.add('tz-dusting');
  if(t === 'full') { ensureFilter(); bumpFilter(); }
  // chapdan o'ngga o'chib boradi: o'chgan joydan zarrachalar ko'tariladi
  try { el.animate([{clipPath: 'inset(-12px -12px -12px -12px)'}, {clipPath: 'inset(-12px -12px -12px 100%)'}], {duration: SWEEP, easing: 'linear', fill: 'forwards'}); } catch{ /* yo'q */ }
  dust(rect, colors, t === 'lite');
}

// ---------------------------------------------------------------- xabarlarni o'chirish: tweb'ning `.bubbles-remover` i
const watched = new WeakSet<Element>();
function watchRemovers() {
  document.querySelectorAll('.bubbles-remover').forEach((rm) => {
    if(watched.has(rm)) return;
    watched.add(rm);
    new MutationObserver((list) => {
      for(const m of list) m.addedNodes.forEach((n) => {
        if(n instanceof HTMLElement && n.matches('.bubble, .bubbles-group, .bubbles-date-group')) {
          disintegrate(n);
          haptic('select');
        }
      });
    }).observe(rm, {childList: true});
  });
}

// ---------------------------------------------------------------- chatni o'chirish: qator joyi oldindan eslab qolinadi
const pending = new Map<string, {rect: DOMRect; colors: string[]; at: number}>();
/** Chat o'chirish so'ralganda (surish yoki menyu) qatorni eslab qolamiz: tasdiqlangach tweb uni darrov olib tashlaydi. */
export function rememberRow(row: HTMLElement | null | undefined) {
  const id = row?.dataset.peerId;
  if(!row || !id) return;
  pending.set(id, {rect: row.getBoundingClientRect(), colors: colorsOf(row), at: Date.now()});
}
function onDialogDrop(d: any) {
  const id = String(d?.peerId ?? '');
  const p = pending.get(id);
  pending.delete(id);
  const t = tier();
  if(!p || t === 'off' || Date.now() - p.at > 60000) return;
  // qator hali turgan bo'lsa (tweb keyinroq olib tashlasa) — o'zini yashiramiz
  const row = document.querySelector<HTMLElement>(`.chatlist-chat[data-peer-id="${id}"]`);
  row?.classList.add('tz-dusting');
  dust(p.rect, p.colors, t === 'lite', true);
  haptic('success');
}

// ---------------------------------------------------------------- ovozli xabar: yuborish va bekor qilish
function sendFx(btn: HTMLElement | null) {
  const t = tier();
  if(t === 'off' || !btn) return;
  const r = btn.getBoundingClientRect();
  if(!VIS(r)) return;
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  haptic('success');
  if(t === 'full') {
    for(let i = 0; i < 2; i++) {
      const ring = document.createElement('div'); ring.className = 'tz-fx-ring';
      ring.style.left = cx + 'px'; ring.style.top = cy + 'px';
      document.body.append(ring);
      ring.animate([{transform: 'translate(-50%,-50%) scale(.6)', opacity: .55}, {transform: 'translate(-50%,-50%) scale(2.6)', opacity: 0}], {duration: 520, delay: i * 110, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'both'}).finished.then(() => ring.remove(), () => ring.remove());
    }
  }
  // ovoz kapsulasi: tugmadan chat tomon yoy bo'ylab uchadi
  const pill = document.createElement('div'); pill.className = 'tz-fx-pill';
  for(let i = 0; i < 9; i++) { const b = document.createElement('i'); b.style.height = (5 + Math.round(Math.abs(Math.sin(i * 1.7)) * 12)) + 'px'; pill.append(b); }
  pill.style.left = cx + 'px'; pill.style.top = cy + 'px';
  document.body.append(pill);
  const tx = -Math.min(120, r.left * 0.35), ty = -Math.min(140, cy * 0.3);
  pill.animate([
    {transform: 'translate(-50%,-50%) scale(.4)', opacity: 0},
    {transform: `translate(calc(-50% + ${tx * 0.35}px), calc(-50% + ${ty * 0.7}px)) scale(1)`, opacity: 1, offset: 0.35},
    {transform: `translate(calc(-50% + ${tx}px), calc(-50% + ${ty}px)) scale(.55)`, opacity: 0}
  ], {duration: t === 'full' ? 440 : 300, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'both'}).finished.then(() => pill.remove(), () => pill.remove());
}
function cancelFx(input: any) {
  const t = tier();
  if(t === 'off') return;
  const box = (input?.inputContainer || input?.messageInput?.closest?.('.chat-input-container') || document.querySelector('.chat-input-container')) as HTMLElement | null;
  const r = box?.getBoundingClientRect();
  if(!r || !VIS(r)) return;
  haptic('warning');
  const x = r.left + 30, y = r.top + r.height / 2;
  const stage = document.createElement('div'); stage.className = 'tz-fx-bin'; stage.setAttribute('aria-hidden', 'true');
  stage.style.left = x + 'px'; stage.style.top = y + 'px';
  const mic = document.createElement('div'); mic.className = 'tz-fx-mic'; mic.append(icon('mic', 22));
  const can = document.createElement('div'); can.className = 'tz-fx-can';
  const lid = document.createElement('div'); lid.className = 'tz-fx-lid';
  const body = document.createElement('div'); body.className = 'tz-fx-body';
  can.append(lid, body);
  stage.append(can, mic);
  document.body.append(stage);
  const quick = t === 'lite';
  const D = quick ? 420 : 680;
  // mikrofon: tepaga sakraydi, aylanadi va savatga tushadi
  mic.animate([
    {transform: 'translate(-50%,-50%) rotate(0) scale(1)', opacity: 1},
    {transform: 'translate(-50%,-260%) rotate(-200deg) scale(1)', opacity: 1, offset: 0.4},
    {transform: 'translate(-50%,-10%) rotate(-360deg) scale(.55)', opacity: 1, offset: 0.72},
    {transform: 'translate(-50%,40%) rotate(-360deg) scale(.4)', opacity: 0}
  ], {duration: D, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'both'});
  // savat pastdan chiqadi, qopqoq ochilib yopiladi, keyin silkinib ketadi
  can.animate([
    {transform: 'translate(-50%,60%) scale(.6)', opacity: 0},
    {transform: 'translate(-50%,-10%) scale(1)', opacity: 1, offset: 0.25},
    {transform: 'translate(-50%,-10%) rotate(0)', opacity: 1, offset: 0.78},
    {transform: 'translate(-50%,-10%) rotate(-8deg)', opacity: 1, offset: 0.84},
    {transform: 'translate(-50%,-10%) rotate(6deg)', opacity: 1, offset: 0.9},
    {transform: 'translate(-50%,70%) scale(.7)', opacity: 0}
  ], {duration: D + 120, easing: 'ease-out', fill: 'both'});
  lid.animate([
    {transform: 'rotate(0)'}, {transform: 'rotate(-38deg)', offset: 0.3}, {transform: 'rotate(-38deg)', offset: 0.62}, {transform: 'rotate(0)', offset: 0.74}, {transform: 'rotate(0)'}
  ], {duration: D, easing: 'ease-in-out', fill: 'both'});
  setTimeout(() => stage.remove(), D + 200);
}

/** Hozirgi chatdagi ChatRecording'ni bir marta o'raymiz (holdrec.ts ham, tweb tugmalari ham shu usullarni chaqiradi). */
function wrapRecorder() {
  const input = (hotReloadGuard as any).appImManager?.chat?.input;
  const rc = input?.recordingController;
  if(!rc || rc.__tzFx) return;
  rc.__tzFx = true;
  const send = rc.handleSendButtonClick, cancel = rc.onCancelRecordClick;
  if(typeof send === 'function') rc.handleSendButtonClick = function(this: any, ...a: any[]) {
    if(this.active) { try { sendFx(input.btnSend); } catch{ /* animatsiya muhim emas */ } }
    return send.apply(this, a);
  };
  if(typeof cancel === 'function') rc.onCancelRecordClick = function(this: any, ...a: any[]) {
    if(this.active) { try { cancelFx(input); } catch{ /* animatsiya muhim emas */ } }
    return cancel.apply(this, a);
  };
}

let started = false;
export function startFx() {
  if(started) return;
  started = true;
  addEventListener('resize', size);
  rootScope.addEventListener('dialog_drop' as any, onDialogDrop);
  // tweb'ning chat menyusi (uzoq bosish / o'ng tugma) — qator joyini eslab qolish
  document.addEventListener('contextmenu', (e) => rememberRow((e.target as HTMLElement)?.closest?.<HTMLElement>('.chatlist-chat')), true);
  // yozish tugmasiga tegishdan oldin (pointerdown touchstart'dan oldin keladi) o'raymiz
  document.addEventListener('pointerdown', (e) => { if((e.target as HTMLElement)?.closest?.('.btn-send, .btn-record-cancel, .chat-input')) wrapRecorder(); }, true);
  const scan = () => { if(document.hidden) return; watchRemovers(); wrapRecorder(); };
  scan();
  setInterval(scan, 1500);
}
