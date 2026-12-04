// Diktovka va ovoz yozish animatsiyasi.
//  - Ovozli xabar yozayotganda gapingiz shu zahoti matnga aylanib, tepada ko'rinadi: «Matn qilib yuborish» bosilsa
//    ovoz o'rniga matn ketadi, «Tahrirlash» — matn yozish maydoniga tushadi. Qo'yib yuborsangiz — oddiy ovozli xabar.
//  - Yozish maydonidagi 🎙 «Diktovka» tugmasi: gapiring — matn o'zi yoziladi (ovozli xabar yozilmaydi).
//  - Yozish paytida mikrofon tugmasi atrofida ovoz balandligiga qarab to'lqinlanadigan doiralar (telefondagi Telegram kabi).
// Nutqni tanishni brauzer bajaradi (Chrome/Edge/Safari: Web Speech API), o'zbek tili ham bor.
import {hotReloadGuard} from '@lib/solidjs/hotReloadGuardProvider';
import {ensureStyle} from './style';
import {icon} from './icons';
import {animPrefs} from './anim';
import {sttPrefs, STT_EVENT} from './stt';
import {capitalize, joinSpeech, levelFrom, speechLang} from './stt-core';

const SR: any = typeof window !== 'undefined' ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition : undefined;
export const dictSupported = () => !!SR;
const LS_CONFLICT = 'toza_dict_conflict';
const IS_ANDROID = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);
const reduced = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch{ return false; } };
const chatInput = (): any => (hotReloadGuard as any).appImManager?.chat?.input;
const h = (tag: string, cls = '', text = '') => { const e = document.createElement(tag); if(cls) e.className = cls; if(text) e.textContent = text; return e; };

// ------------------------------------------------------------------ nutqni tanish
type Session = {stop(): void; text(): string};
function listen(o: {track?: MediaStreamTrack; onText: (text: string, interim: string) => void; onFinal?: (chunk: string) => void; onEnd: (err?: string) => void}): Session | undefined {
  if(!SR) return;
  const rec = new SR();
  rec.lang = speechLang(sttPrefs().lang, navigator.language);
  rec.continuous = true;
  rec.interimResults = true;
  rec.maxAlternatives = 1;
  const finals: string[] = [];
  let stopped = false, err = '', lastInterim = '';
  rec.onresult = (e: any) => {
    let interim = '';
    for(let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if(r.isFinal) { const t = r[0].transcript; finals.push(t); o.onFinal?.(t); } else interim += r[0].transcript;
    }
    lastInterim = interim;
    const j = joinSpeech(finals, interim);
    o.onText(j.text, j.interim);
  };
  rec.onerror = (e: any) => { err = e?.error || 'error'; };
  // Chrome uzoq jimlikdan keyin o'zi to'xtaydi: biz to'xtatmagan bo'lsak qayta ulaymiz
  rec.onend = () => {
    if(!stopped && (!err || err === 'no-speech')) { err = ''; try { o.track ? rec.start(o.track) : rec.start(); return; } catch{ /* bo'lmadi */ } }
    o.onEnd(err && err !== 'aborted' && err !== 'no-speech' ? err : undefined);
  };
  try { o.track ? rec.start(o.track) : rec.start(); } catch(e: any) { o.onEnd(e?.message || 'start'); return; }
  return {
    stop: () => { stopped = true; try { rec.stop(); } catch{ /* allaqachon */ } },
    text: () => joinSpeech([...finals, lastInterim], '').text
  };
}
const errText = (e: string) => e === 'not-allowed' || e === 'service-not-allowed' ? 'Mikrofon yoki nutqni tanishga ruxsat berilmagan.' :
  e === 'network' ? 'Internet yo\'q: nutqni tanish uchun internet kerak.' :
  e === 'language-not-supported' ? 'Bu brauzer tanlangan tilni tanimaydi. Toza sozlamalari → Matnga aylantirish → tilni o\'zgartiring.' :
  e === 'audio-capture' ? 'Mikrofon band.' : 'Nutqni tanib bo\'lmadi.';

// ------------------------------------------------------------------ yozish paytidagi panel
let panel: HTMLElement | null = null, panelText: HTMLElement, panelInterim: HTMLElement, panelBtns: HTMLElement;
function placeAbove(el: HTMLElement) {
  const ci = document.querySelector<HTMLElement>('.chat.active .chat-input-container, .chat.active .chat-input') || document.querySelector<HTMLElement>('.chat-input');
  const r = ci?.getBoundingClientRect();
  if(!r || !r.width) return;
  el.style.left = `${Math.max(8, r.left + 8)}px`;
  el.style.width = `${Math.min(r.width - 16, 640)}px`;
  el.style.bottom = `${Math.max(8, window.innerHeight - r.top + 8)}px`;
}
function openPanel(kind: 'rec' | 'dict', onSend?: () => void, onEdit?: () => void, onDone?: () => void) {
  ensureStyle();
  closePanel();
  panel = h('div', 'tz-dict tz-dict-' + kind);
  panel.setAttribute('role', 'status');
  panel.setAttribute('aria-live', 'polite');
  const head = h('div', 'tz-dict-head');
  const wave = h('span', 'tz-dict-wave'); for(let i = 0; i < 4; i++) wave.append(h('i'));
  head.append(wave, h('span', '', kind === 'rec' ? 'Matnga aylantirilmoqda' : 'Gapiring, matn o\'zi yoziladi'));
  const body = h('div', 'tz-dict-body');
  panelText = h('span'); panelInterim = h('span', 'tz-dict-interim', '…');
  body.append(panelText, panelInterim);
  panelBtns = h('div', 'tz-dict-btns');
  const b = (t: string, fn: () => void, main = false) => {
    const x = h('button', main ? 'tz-dict-main' : '', t) as HTMLButtonElement;
    x.type = 'button';
    // bosish yozishni to'xtatib qo'ymasin (tweb tashqariga bosilganda yozishni bekor qiladi)
    x.addEventListener('pointerdown', (e) => { e.stopPropagation(); }, true);
    x.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); fn(); });
    return x;
  };
  if(onEdit) panelBtns.append(b('Tahrirlash', onEdit));
  if(onSend) panelBtns.append(b('Matn qilib yuborish', onSend, true));
  if(onDone) panelBtns.append(b('Tayyor', onDone, true));
  panelBtns.hidden = kind === 'rec';
  panel.append(head, body, panelBtns);
  document.body.append(panel);
  placeAbove(panel);
}
function paintPanel(text: string, interim: string) {
  if(!panel) return;
  panelText.textContent = text ? capitalize(text) + ' ' : '';
  panelInterim.textContent = interim || (text ? '' : '…');
  if(text || interim) panelBtns.hidden = false;
  placeAbove(panel);
}
function panelNote(t: string) {
  if(!panel) return;
  panel.classList.add('tz-dict-err');
  panelInterim.textContent = t;
  panelBtns.hidden = true;
}
function closePanel() { panel?.remove(); panel = null; }

// ------------------------------------------------------------------ to'lqin animatsiyasi
let blob: HTMLElement | null = null, raf = 0;
function startBlob(source?: MediaStreamAudioSourceNode) {
  stopBlob();
  const a = animPrefs();
  if(!a.on || !a.rec || reduced()) return;
  const btn = document.querySelector<HTMLElement>('.chat.active .btn-send') || document.querySelector<HTMLElement>('.btn-send');
  if(!btn) return;
  ensureStyle();
  blob = h('div', 'tz-recblob');
  blob.append(h('i', 'tz-rb1'), h('i', 'tz-rb2'), h('i', 'tz-rb3'));
  document.body.append(blob);
  let analyser: AnalyserNode | undefined, data: Uint8Array | undefined;
  try {
    if(source) { analyser = source.context.createAnalyser(); analyser.fftSize = 512; source.connect(analyser); data = new Uint8Array(analyser.fftSize); }
  } catch{ analyser = undefined; }
  let lv = 0, t = 0;
  const el = blob;
  const tick = () => {
    if(blob !== el) { try { analyser && source?.disconnect(analyser); } catch{ /* uzilgan */ } return; }
    const r = btn.getBoundingClientRect();
    if(!r.width) { el.style.opacity = '0'; raf = requestAnimationFrame(tick); return; }
    el.style.opacity = '';
    el.style.left = `${r.left + r.width / 2}px`;
    el.style.top = `${r.top + r.height / 2}px`;
    el.style.setProperty('--tz-sz', `${r.width}px`);
    if(analyser && data) { analyser.getByteTimeDomainData(data as any); lv = levelFrom(data, lv); } else lv = 0.25 + Math.sin((t += 0.05)) * 0.1;
    el.style.setProperty('--tz-lv', lv.toFixed(3));
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
}
function stopBlob() {
  cancelAnimationFrame(raf);
  if(blob) { const b = blob; blob = null; b.classList.add('tz-out'); setTimeout(() => b.remove(), 220); }
}

// ------------------------------------------------------------------ ovozli xabar yozilayotganda (patches/0007)
let recSession: Session | undefined, silentTimer = 0;
/** tweb ovoz yozishni boshlaganda chaqiradi (mikrofon oqimi tayyor bo'lgach). */
export function tozaRecStart(source?: MediaStreamAudioSourceNode) {
  try { startBlob(source); } catch{ /* animatsiya muhim emas */ }
  const p = sttPrefs();
  if(!p.live || !SR) return;
  try { if(IS_ANDROID && localStorage.getItem(LS_CONFLICT)) return; } catch{ /* yo'q */ }
  const track = source?.mediaStream?.getAudioTracks?.()[0];
  const finish = (how: 'send' | 'edit') => {
    const text = capitalize(recSession?.text() || '');
    const input = chatInput();
    const rc = input?.recordingController;
    stopRec();
    if(!text || !input) return;
    try { rc?.onCancelRecordClick?.(); } catch{ /* allaqachon to'xtagan */ }
    setTimeout(() => {
      try { input.insertAtCaret(text); } catch{ /* maydon yo'q */ }
      if(how === 'send') setTimeout(() => { try { input.sendMessage(); } catch{ /* yuborilmadi */ } }, 60);
    }, 60);
  };
  openPanel('rec', () => finish('send'), () => finish('edit'));
  let heard = false;
  recSession = listen({
    track,
    onText: (t, i) => { heard = heard || !!(t || i); paintPanel(t, i); },
    onEnd: (err) => {
      if(err) {
        // ba'zi Android telefonlarda mikrofonni yozish bilan bir vaqtda ikkinchi marta ochib bo'lmaydi
        if(IS_ANDROID && (err === 'audio-capture' || err === 'network' && !heard)) { try { localStorage.setItem(LS_CONFLICT, '1'); } catch{ /* yo'q */ } }
        panelNote(errText(err) + (err === 'audio-capture' ? ' Yozish bilan birga ishlamadi — yozish maydonidagi 🎙 Diktovka tugmasidan foydalaning.' : ''));
      }
    }
  });
  // Android: 8 soniyada hech narsa tanilmasa — tanishni to'xtatamiz (mikrofonni ovozli xabarga qoldiramiz)
  if(IS_ANDROID) silentTimer = window.setTimeout(() => { if(!heard && recSession) { recSession.stop(); recSession = undefined; closePanel(); } }, 8000);
}
function stopRec() {
  clearTimeout(silentTimer);
  recSession?.stop(); recSession = undefined;
  closePanel();
}
/** tweb yozishni tugatganda (yuborildi yoki bekor qilindi). */
export function tozaRecStop() {
  stopBlob();
  stopRec();
}

// ------------------------------------------------------------------ Diktovka tugmasi
let dictSession: Session | undefined, dictBtn: HTMLElement | undefined;
function stopDict() {
  dictSession?.stop(); dictSession = undefined;
  dictBtn?.classList.remove('on'); dictBtn = undefined;
  closePanel();
}
function startDict(btn: HTMLElement, input: any) {
  if(dictSession) { stopDict(); return; }
  dictBtn = btn;
  btn.classList.add('on');
  try { input.messageInput?.focus?.(); } catch{ /* yo'q */ }
  openPanel('dict', undefined, undefined, () => stopDict());
  let first = input.isInputEmpty?.() !== false;
  dictSession = listen({
    onText: (_t, i) => paintPanel('', i),
    onFinal: (chunk) => {
      let s = chunk.trim(); if(!s) return;
      if(first) { s = capitalize(s); first = false; }
      try { input.insertAtCaret(s + ' '); } catch{ /* maydon yo'q */ }
    },
    onEnd: (err) => {
      if(err) { panelNote(errText(err)); setTimeout(() => { if(!dictSession) closePanel(); }, 3500); }
      dictSession = undefined; dictBtn?.classList.remove('on'); dictBtn = undefined;
      if(!err) closePanel();
    }
  });
  if(!dictSession) { btn.classList.remove('on'); dictBtn = undefined; }
}
function mountButton() {
  const input = chatInput();
  const anchor: HTMLElement | undefined = input?.btnToggleEmoticons;
  const on = sttPrefs().button && !!SR;
  const old = anchor?.parentElement?.querySelector<HTMLElement>('.tz-dictbtn');
  if(!on) { old?.remove(); return; }
  if(!anchor?.parentElement || old) return;
  const btn = h('button', 'btn-icon tz-dictbtn') as HTMLButtonElement;
  btn.type = 'button';
  btn.title = 'Diktovka: gapiring — matn o\'zi yoziladi';
  btn.setAttribute('aria-label', 'Diktovka');
  btn.append(icon('mic', 22));
  btn.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); startDict(btn, input); });
  anchor.before(btn);
}

let started = false;
export function startDictation() {
  if(started) return;
  started = true;
  if(SR) {
    window.setInterval(() => { try { mountButton(); } catch{ /* chat yo'q */ } }, 1500);
    window.addEventListener(STT_EVENT, () => { try { mountButton(); } catch{ /* chat yo'q */ } });
    window.addEventListener('resize', () => { if(panel) placeAbove(panel); });
    document.addEventListener('visibilitychange', () => { if(document.hidden && dictSession) stopDict(); });
  }
}
/** Sozlamalardan: «yozish bilan birga ishlamadi» belgisini tozalash (qayta urinib ko'rish). */
export const resetDictConflict = () => { try { localStorage.removeItem(LS_CONFLICT); } catch{ /* yo'q */ } };
export const dictConflict = () => { try { return IS_ANDROID && !!localStorage.getItem(LS_CONFLICT); } catch{ return false; } };
