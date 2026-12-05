// Diktovka va ovoz yozish animatsiyasi (telefondagi Telegram 13.3 kabi).
//  - Ovozli xabar yozayotganda gapingiz shu zahoti matnga aylanib, tepada yorqin kartada chiqadi. Kartaning tepasida:
//    ⚙ (sozlamalar), 🌐 til (bosib almashtiriladi), 💬 «Yuborish» — ovoz o'rniga matn ketadi. Kartani bossangiz — matn
//    yozish maydoniga tushadi (tahrirlash). Odatdagidek qo'yib yuborsangiz — ovozli xabar ketadi.
//  - Matnni kim chiqaradi:
//      kompyuterda — brauzerning nutqni tanish xizmati (Web Speech, mikrofon oqimining o'zi beriladi);
//      telefonda — shu qurilmadagi model (Whisper): telefon mikrofonni yozish bilan birga ikkinchi marta bermaydi,
//      shuning uchun yozilayotgan ovozning o'zi har 1,5 soniyada modelga beriladi. Model bir marta yuklab olinadi.
//  - Yozish maydonidagi 🎙 «Diktovka» tugmasi: gapiring — matn o'zi yoziladi (ovozli xabar yozilmaydi).
//  - Yozish paytida mikrofon tugmasi atrofida ovoz balandligiga qarab to'lqinlanadigan doiralar.
import {hotReloadGuard} from '@lib/solidjs/hotReloadGuardProvider';
import {ensureStyle} from './style';
import {icon} from './icons';
import {animPrefs} from './anim';
import {downloadModel, modelReady, setSttPrefs, sttPrefs, transcribePcm, sttDevice, STT_EVENT} from './stt';
import {LANGS, MODELS, capitalize, joinSpeech, levelFrom, resample, rms, speechLang} from './stt-core';

const SR: any = typeof window !== 'undefined' ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition : undefined;
export const dictSupported = () => !!SR;
// Telefonni aniqlash: Android Chrome ba'zan kompyuter UA'sini yuboradi («Kompyuter versiyasi»), shuning uchun sensorli ekranni ham hisobga olamiz
const IS_MOBILE = typeof navigator !== 'undefined' && (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || !!(navigator as any).userAgentData?.mobile ||
  (navigator.maxTouchPoints > 0 && (() => { try { return matchMedia('(pointer: coarse)').matches; } catch{ return false; } })()));
const LS_DEV = 'toza_live_device';
const reduced = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch{ return false; } };
const chatInput = (): any => (hotReloadGuard as any).appImManager?.chat?.input;
const h = (tag: string, cls = '', text = '') => { const e = document.createElement(tag); if(cls) e.className = cls; if(text) e.textContent = text; return e; };
const langName = () => { const l = sttPrefs().lang; return l === 'auto' ? 'Avto' : LANGS.find((x) => x.id === l)!.name.replace(/cha$/, ''); };

// ------------------------------------------------------------------ nutqni tanish: brauzer (Web Speech)
type Live = {stop(): void; finish(): Promise<string>};
type OnText = (done: string, fresh: string) => void;
function listenBrowser(o: {track?: MediaStreamTrack; onText: OnText; onFinal?: (chunk: string) => void; onEnd: (err?: string) => void}): Live | undefined {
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
  const text = () => joinSpeech([...finals, lastInterim], '').text;
  return {
    stop: () => { stopped = true; try { rec.stop(); } catch{ /* allaqachon */ } },
    finish: async() => { stopped = true; try { rec.stop(); } catch{ /* allaqachon */ } return text(); }
  };
}

// ------------------------------------------------------------------ nutqni tanish: shu qurilmadagi model (yozilayotgan ovozdan)
/** Jonli matn holati (panel pastidagi kichik yozuv): nima bo'layotganini telefonda ko'rish uchun. */
type DevStat = {sec: number; wall: number; vol: number; runs: number; quiet: number; empty: number; ms: number; busy: boolean; raw: string; ctx: string; via: string};
// Ovozni AudioWorklet orqali olamiz: u ovoz oqimida ishlaydi va asosiy oqim band bo'lganda bo'laklarni tashlab ketmaydi
// (ScriptProcessor telefonda bo'laklarni yo'qotardi: 29 soniyadan 17 soniyasi yetib kelgan). Bo'lmasa — ScriptProcessor.
const WORKLET_SRC = `registerProcessor('toza-tap', class extends AudioWorkletProcessor {
  process(inputs) { const c = inputs[0] && inputs[0][0]; if(c && c.length) this.port.postMessage(c.slice(0)); return true; }
});`;
const workletReady = new WeakMap<BaseAudioContext, Promise<void>>();
function listenDevice(source: MediaStreamAudioSourceNode, onText: OnText, onError: (e: string) => void, onStat?: (s: DevStat) => void): Live {
  const ctx = source.context as AudioContext, rate = ctx.sampleRate, t0wall = performance.now();
  const mute = ctx.createGain();
  mute.gain.value = 0;
  let chunks: Float32Array[] = [], len = 0, committed = '', current = '', busy: Promise<void> | null = null, stopped = false, fails = 0, total = 0;
  const st: DevStat = {sec: 0, wall: 0, vol: 0, runs: 0, quiet: 0, empty: 0, ms: 0, busy: false, raw: '', ctx: '', via: ''};
  const stat = () => { st.sec = total / rate; st.wall = (performance.now() - t0wall) / 1000; st.ctx = ctx.state === 'running' ? '' : ctx.state; onStat?.(st); };
  const push = (d: Float32Array) => { if(!stopped) { chunks.push(d); len += d.length; total += d.length; } };
  let node: AudioNode | undefined;
  const useProcessor = () => {
    if(stopped || node) return;
    const proc = ctx.createScriptProcessor(4096, 1, 1);
    proc.onaudioprocess = (e) => push(new Float32Array(e.inputBuffer.getChannelData(0)));
    node = proc; st.via = 'sp';
    try { source.connect(proc); proc.connect(mute); mute.connect(ctx.destination); } catch(e: any) { onError(e?.message || 'audio'); }
  };
  if(ctx.audioWorklet && typeof AudioWorkletNode !== 'undefined') {
    let ready = workletReady.get(ctx);
    if(!ready) {
      ready = ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([WORKLET_SRC], {type: 'text/javascript'})));
      workletReady.set(ctx, ready);
    }
    ready.then(() => {
      if(stopped || node) return;
      const w = new AudioWorkletNode(ctx, 'toza-tap', {numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1, channelCountMode: 'explicit'});
      w.port.onmessage = (e) => push(e.data as Float32Array);
      node = w; st.via = 'aw';
      source.connect(w); w.connect(mute); mute.connect(ctx.destination);
    }).catch(() => { workletReady.delete(ctx); useProcessor(); });
  } else useProcessor();
  const take = () => {
    const n = chunks.length, all = new Float32Array(chunks.reduce((a, c) => a + c.length, 0));
    let off = 0; for(const c of chunks) { all.set(c, off); off += c.length; }
    return {n, pcm: resample(all, rate, 16000)};
  };
  const run = async(final = false) => {
    if(len < rate * (final ? 0.4 : 1)) return;
    const {n, pcm} = take();
    st.vol = rms(pcm);
    if(st.vol < 0.004) { st.quiet++; stat(); return; }        // jimlik: model o'ylab topmasin
    const t0 = performance.now();
    st.busy = true; stat();
    try {
      const r = await transcribePcm(pcm);
      current = r.text; st.raw = r.raw.trim().slice(0, 40);
      if(!r.text) st.empty++;
      fails = 0;
    } catch(e: any) { st.busy = false; stat(); if(++fails === 2) onError(e?.message || 'model'); return; }
    finally { st.runs++; st.ms = performance.now() - t0; }
    st.busy = false; stat();
    // 24 soniyadan uzun bo'lsa: shu bo'lakni yakunlab, yangisini boshlaymiz (model bir martada 30 soniyani eshitadi)
    if(!final && len > rate * 24) {
      committed = (committed + ' ' + current).trim(); current = '';
      chunks = chunks.slice(n); len = chunks.reduce((a, c) => a + c.length, 0);
    }
    if(!stopped || final) onText(committed, current);
  };
  const tick = window.setInterval(() => { if(!busy && !stopped) stat(); if(!busy && !stopped) busy = run().finally(() => { busy = null; }); }, 1500);
  const detach = () => { clearInterval(tick); try { if(node) { source.disconnect(node); node.disconnect(); } mute.disconnect(); } catch{ /* uzilgan */ } };
  return {
    stop: () => { stopped = true; detach(); },
    finish: async() => {
      stopped = true; detach();
      if(busy) await busy;
      await run(true);
      return (committed + ' ' + current).trim();
    }
  };
}

const errText = (e: string) => e === 'not-allowed' || e === 'service-not-allowed' ? 'Mikrofon yoki nutqni tanishga ruxsat berilmagan.' :
  e === 'network' ? 'Internet yo\'q: brauzerning nutqni tanish xizmatiga ulanib bo\'lmadi.' :
  e === 'language-not-supported' ? 'Bu brauzer tanlangan tilni tanimaydi. 🌐 tugmasidan boshqa til tanlang.' :
  e === 'audio-capture' ? 'Mikrofon band.' : 'Matnga aylantirib bo\'lmadi: ' + e;

// ------------------------------------------------------------------ panel (Telegram kabi: tugmalar qatori + yorqin karta)
type Panel = {root: HTMLElement; card: HTMLElement; done: HTMLElement; fresh: HTMLElement; chips: HTMLElement; note: HTMLElement; lang: HTMLElement; tag: HTMLElement};
let panel: Panel | null = null;
function placeAbove(el: HTMLElement) {
  const ci = document.querySelector<HTMLElement>('.chat.active .chat-input-container, .chat.active .chat-input') || document.querySelector<HTMLElement>('.chat-input');
  const r = ci?.getBoundingClientRect();
  if(!r || !r.width) return;
  el.style.left = `${Math.max(8, r.left + 8)}px`;
  el.style.width = `${Math.min(r.width - 16, 640)}px`;
  el.style.bottom = `${Math.max(8, window.innerHeight - r.top + 8)}px`;
}
const guard = (x: HTMLElement, fn: () => void) => {
  // bosish yozishni to'xtatib qo'ymasin (tweb tashqariga bosilganda yozishni bekor qilishi mumkin)
  x.addEventListener('pointerdown', (e) => { e.stopPropagation(); }, true);
  x.addEventListener('touchstart', (e) => { e.stopPropagation(); }, {capture: true, passive: true});
  x.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); fn(); });
};
function chip(ic: string, text: string, fn: () => void, cls = '') {
  const b = h('button', 'tz-dchip ' + cls) as HTMLButtonElement;
  b.type = 'button';
  b.append(icon(ic, 18));
  if(text) b.append(h('span', '', text));
  guard(b, fn);
  return b;
}
function openPanel(o: {kind: 'rec' | 'dict'; onSend?: () => void; onEdit?: () => void; onDone?: () => void; onLang: () => void}) {
  ensureStyle();
  closePanel();
  const root = h('div', 'tz-dict tz-dict-' + o.kind);
  const chips = h('div', 'tz-dchips');
  chips.append(chip('gear', '', () => { import('./stt-ui').then((m) => m.openSttSettings()); }, 'tz-dchip-ic'));
  const lang = chip('translate', langName() + ' ⌃', () => toggleLangMenu(lang, o.onLang));
  chips.append(lang);
  if(o.onSend) chips.append(chip('chat', 'Yuborish', o.onSend, 'tz-dchip-main'));
  if(o.onDone) chips.append(chip('check', 'Tayyor', o.onDone, 'tz-dchip-main'));
  const card = h('div', 'tz-dcard');
  card.setAttribute('role', 'status');
  card.setAttribute('aria-live', 'polite');
  const done = h('span', 'tz-dcard-done'), fresh = h('span', 'tz-dcard-fresh'), caret = h('i', 'tz-dcard-caret'), note = h('div', 'tz-dcard-note'), tag = h('div', 'tz-dcard-tag');
  card.append(done, fresh, caret, note, tag);
  if(o.onEdit) { card.title = 'Bosing: matnni tahrirlash'; guard(card, o.onEdit); }
  root.append(chips, card);
  document.body.append(root);
  panel = {root, card, done, fresh, chips, note, lang, tag};
  setNote(o.kind === 'rec' ? 'Gapiring…' : 'Gapiring, matn o\'zi yoziladi…');
  placeAbove(root);
}
function paintPanel(done: string, fresh: string) {
  if(!panel) return;
  const d = capitalize(done), f = done ? fresh : capitalize(fresh);
  panel.done.textContent = d ? d + (f ? ' ' : '') : '';
  panel.fresh.textContent = f;
  if(d || f) panel.note.textContent = '';
  panel.card.classList.toggle('tz-has', !!(d || f));
  placeAbove(panel.root);
}
/** Kartaning pastida kichik yozuv: matnni kim chiqaryapti (xatoni aniqlash uchun ham). */
const BUILD = String((import.meta as any).env?.VITE_TOZA_BUILD || '').slice(0, 12);
function setTag(t: string) { if(panel) panel.tag.textContent = t + (BUILD ? ' · ' + BUILD : ''); }
function setNote(t: string, err = false, action?: [string, () => void]) {
  if(!panel) return;
  panel.note.replaceChildren(t);
  panel.card.classList.toggle('tz-err', err);
  if(action) { const b = h('button', 'tz-dcard-act', action[0]) as HTMLButtonElement; b.type = 'button'; guard(b, action[1]); panel.note.append(b); }
  placeAbove(panel.root);
}
function closePanel() { langMenu?.remove(); langMenu = null; panel?.root.remove(); panel = null; }

let langMenu: HTMLElement | null = null;
function toggleLangMenu(anchor: HTMLElement, onPick: () => void) {
  if(langMenu) { langMenu.remove(); langMenu = null; return; }
  const m = h('div', 'tz-dlang');
  for(const l of LANGS) {
    const b = h('button', 'tz-dlang-i' + (sttPrefs().lang === l.id ? ' on' : ''), l.name) as HTMLButtonElement;
    b.type = 'button';
    guard(b, () => { setSttPrefs({lang: l.id}); if(panel) panel.lang.querySelector('span')!.textContent = langName() + ' ⌃'; m.remove(); langMenu = null; onPick(); });
    m.append(b);
  }
  const r = anchor.getBoundingClientRect();
  m.style.left = `${r.left}px`;
  m.style.bottom = `${window.innerHeight - r.top + 6}px`;
  document.body.append(m);
  langMenu = m;
}

// ------------------------------------------------------------------ to'lqin animatsiyasi
let blob: HTMLElement | null = null, raf = 0, peak = -1;   // peak: shu yozuvdagi eng baland ovoz (-1 — o'lchanmayapti)
function startBlob(source?: MediaStreamAudioSourceNode) {
  stopBlob();
  peak = -1;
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
    if(analyser) peak = Math.max(peak, lv);
    panel?.card.style.setProperty('--tz-lv', lv.toFixed(3));
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
}
function stopBlob() {
  cancelAnimationFrame(raf);
  if(blob) { const b = blob; blob = null; b.classList.add('tz-out'); setTimeout(() => b.remove(), 220); }
}

// ------------------------------------------------------------------ ovozli xabar yozilayotganda (patches/0007)
let rec: {live?: Live; source?: MediaStreamAudioSourceNode; gen: number} | null = null, gen = 0;
/** Qaysi yo'l: kompyuterda brauzer, telefonda (yoki brauzerda tanish yo'q bo'lsa) shu qurilmadagi model. */
const useDevice = () => { try { if(localStorage.getItem(LS_DEV)) return true; } catch{ /* yo'q */ } return IS_MOBILE || !SR; };

function startLive(source?: MediaStreamAudioSourceNode) {
  if(!rec) return;
  const my = rec.gen;
  rec.live?.stop(); rec.live = undefined;
  paintPanel('', '');
  if(useDevice()) {
    if(!source) { setNote('Mikrofon oqimi topilmadi.', true); return; }
    setTag('Shu qurilmada · ' + MODELS.find((x) => x.id === sttPrefs().model)!.name);
    if(!modelReady()) {
      const m = MODELS.find((x) => x.id === sttPrefs().model)!;
      setNote(`Telefonda yozish paytida matn shu qurilmadagi model bilan chiqadi (bir marta yuklanadi, ${m.size}). `, false, ['Yuklab olish', () => {
        setNote('Yuklanmoqda… 0%');
        downloadModel(m.id, (l, t) => { if(rec?.gen === my && t) setNote(`Yuklanmoqda… ${Math.floor(l / t * 100)}%`); })
          .then(() => { if(rec?.gen === my) { setNote('Gapiring…'); startLive(source); } })
          .catch((e) => { if(rec?.gen === my) setNote('Yuklab bo\'lmadi: ' + (e?.message || e), true); });
      }]);
      return;
    }
    // model xotiradan ishchiga yuklanadi (birinchi marta bir necha soniya): holatini ko'rsatamiz
    setNote('Model ishga tushirilmoqda…');
    downloadModel(sttPrefs().model, (l, t) => { if(rec?.gen === my && t) setNote(`Model ishga tushirilmoqda… ${Math.floor(l / t * 100)}%`); })
      .then(() => {
        if(rec?.gen !== my) return;
        setNote('Gapiring…');
        const name = MODELS.find((x) => x.id === sttPrefs().model)!.name;
        rec.live = listenDevice(source, (d, f) => { if(rec?.gen === my) paintPanel(d, f); }, (e) => { if(rec?.gen === my) setNote(errText(e), true); }, (s) => {
          if(rec?.gen !== my) return;
          // masalan: «Tez · wasm · 9/10s aw · ovoz 0.031 · 3 marta (1 bo'sh) · 2.4s»
          setTag(`${name} · ${sttDevice || '?'} · ${Math.round(s.sec)}/${Math.round(s.wall)}s ${s.via} · ovoz ${s.vol.toFixed(3)} · ${s.runs} marta${s.empty ? ` (${s.empty} bo'sh)` : ''}${s.quiet ? ` · jim ${s.quiet}` : ''}${s.runs ? ` · ${(s.ms / 1000).toFixed(1)}s` : ''}${s.ctx ? ` · audio ${s.ctx}` : ''}${s.busy ? ' · ishlayapti…' : ''}${s.raw ? ` · «${s.raw}»` : ''}`);
          if(s.busy && !s.runs && panel && !panel.card.classList.contains('tz-has')) setNote('Matnga aylantirilmoqda…');
        });
      })
      .catch((e) => { if(rec?.gen === my) setNote('Model ishga tushmadi: ' + (e?.message || e), true); });
    return;
  }
  setTag('Brauzer');
  const track = source?.mediaStream?.getAudioTracks?.()[0];
  let heard = false, waits = 0;
  // brauzer 6 soniyada hech narsa bermasa (mikrofon band, xizmat yo'q): shu qurilmadagi modelga o'tamiz va eslab qolamiz
  const toDevice = (force = false) => {
    if(heard || rec?.gen !== my) return;
    // hali gapirilmagan bo'lsa (ovoz jim) — kutishda davom etamiz
    if(!force && peak >= 0 && peak < 0.12 && ++waits < 3) { t = window.setTimeout(toDevice, 3000); return; }
    try { localStorage.setItem(LS_DEV, '1'); } catch{ /* yo'q */ }
    startLive(source);
  };
  let t = window.setTimeout(toDevice, 6000);
  rec.live = listenBrowser({
    track,
    onText: (d, f) => { if(rec?.gen === my) { if(d || f) { heard = true; clearTimeout(t); } paintPanel(d, f); } },
    onEnd: (err) => { if(err && rec?.gen === my) { clearTimeout(t); toDevice(true); } }
  });
  if(!rec.live) { clearTimeout(t); toDevice(true); }
}

/** tweb ovoz yozishni boshlaganda chaqiradi (mikrofon oqimi tayyor bo'lgach). */
export function tozaRecStart(source?: MediaStreamAudioSourceNode) {
  try { startBlob(source); } catch{ /* animatsiya muhim emas */ }
  try { window.dispatchEvent(new CustomEvent('toza-rec', {detail: {phase: 'start', source}})); } catch{ /* Tozachi ovozga qarab og'iz ochadi */ }
  if(!sttPrefs().live) return;
  stopRec();
  rec = {source, gen: ++gen};
  const my = rec.gen;
  const finish = async(how: 'send' | 'edit') => {
    if(!rec || rec.gen !== my) return;
    const live = rec.live;
    if(panel) setNote(how === 'send' ? 'Yuborilmoqda…' : '');
    const text = capitalize(await (live?.finish() ?? Promise.resolve('')));
    const input = chatInput();
    const rc = input?.recordingController;
    stopRec();
    if(!input) return;
    try { rc?.onCancelRecordClick?.(); } catch{ /* allaqachon to'xtagan */ }
    if(!text) return;
    setTimeout(() => {
      try { input.insertAtCaret(text); } catch{ /* maydon yo'q */ }
      if(how === 'send') setTimeout(() => { try { input.sendMessage(); } catch{ /* yuborilmadi */ } }, 60);
    }, 60);
  };
  openPanel({kind: 'rec', onSend: () => finish('send'), onEdit: () => finish('edit'), onLang: () => startLive(source)});
  startLive(source);
}
function stopRec() {
  rec?.live?.stop();
  rec = null;
  closePanel();
}
/** tweb yozishni tugatganda (yuborildi yoki bekor qilindi). */
export function tozaRecStop() {
  stopBlob();
  try { window.dispatchEvent(new CustomEvent('toza-rec', {detail: {phase: 'stop'}})); } catch{ /* Tozachi */ }
  stopRec();
}

// ------------------------------------------------------------------ Diktovka tugmasi
let dict: Live | undefined, dictBtn: HTMLElement | undefined;
function stopDict() {
  dict?.stop(); dict = undefined;
  dictBtn?.classList.remove('on'); dictBtn = undefined;
  closePanel();
}
function startDict(btn: HTMLElement, input: any) {
  if(dict) { stopDict(); return; }
  dictBtn = btn;
  btn.classList.add('on');
  try { input.messageInput?.focus?.(); } catch{ /* yo'q */ }
  let first = input.isInputEmpty?.() !== false;
  const begin = () => {
    dict?.stop();
    dict = listenBrowser({
      onText: (_d, f) => paintPanel('', f),
      onFinal: (chunk) => {
        let s = chunk.trim(); if(!s) return;
        if(first) { s = capitalize(s); first = false; }
        try { input.insertAtCaret(s + ' '); } catch{ /* maydon yo'q */ }
      },
      onEnd: (err) => {
        if(err) { setNote(errText(err), true); setTimeout(() => { if(!dict) closePanel(); }, 3500); }
        dict = undefined; dictBtn?.classList.remove('on'); dictBtn = undefined;
        if(!err) closePanel();
      }
    });
  };
  openPanel({kind: 'dict', onDone: () => stopDict(), onLang: begin});
  begin();
  if(!dict) { btn.classList.remove('on'); dictBtn = undefined; }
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
  window.setInterval(() => { try { mountButton(); } catch{ /* chat yo'q */ } }, 1500);
  window.addEventListener(STT_EVENT, () => { try { mountButton(); } catch{ /* chat yo'q */ } });
  window.addEventListener('resize', () => { if(panel) placeAbove(panel.root); });
  document.addEventListener('visibilitychange', () => { if(document.hidden && dict) stopDict(); });
}
/** Telefonda yozish paytidagi matn shu qurilmadagi model bilan chiqadi. */
export const liveNeedsModel = () => useDevice();
