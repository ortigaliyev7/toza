// Kelgan (va o'zingiz yuborgan) ovozli xabarni matnga aylantirish — xabar yonidagi «→A» tugmasi.
//  1) Telegram serveri (eng aniq): Premium bo'lsa cheksiz, Premium'siz — Telegram beradigan haftalik bepul urinishlar.
//  2) Shu qurilmada (100% maxfiy): Whisper modeli brauzerda ishlaydi, ovoz hech qayerga yuborilmaydi.
//     Model bir marta yuklab olinadi (Toza sozlamalari → Matnga aylantirish), keyin internetsiz ham ishlaydi.
// tweb'ning o'z tugmasi va matn ko'rinishi ishlatiladi: natija `message_transcribed` hodisasi bilan beriladi.
import rootScope from '@lib/rootScope';
import appDownloadManager from '@lib/appDownloadManager';
import {MODELS, TextCache, chooseEngine, cleanText, isQuotaError, normPrefs, trialFrom, whisperLang} from './stt-core';
import type {SttPrefs, Trial} from './stt-core';

const LS = 'toza_stt', LS_TRIAL = 'toza_stt_trial', LS_READY = 'toza_stt_ready', LS_CACHE = 'toza_stt_cache';
export const STT_EVENT = 'toza-stt';
const TF_URL = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js';

const lsGet = (k: string) => { try { return localStorage.getItem(k); } catch{ return null; } };
const lsSet = (k: string, v: string | null) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch{ /* xotira yopiq */ } };
const parse = (s: string | null) => { try { return JSON.parse(s || 'null'); } catch{ return null; } };

export const sttPrefs = (): SttPrefs => normPrefs(parse(lsGet(LS)));
export function setSttPrefs(p: Partial<SttPrefs>) {
  lsSet(LS, JSON.stringify({...sttPrefs(), ...p}));
  window.dispatchEvent(new Event(STT_EVENT));
}
export const trialState = (): Trial | undefined => parse(lsGet(LS_TRIAL)) || undefined;
/** Qaysi modellar yuklab olingan (shu brauzerda). */
export const readyModels = (): string[] => parse(lsGet(LS_READY)) || [];
const markReady = (id: string, on: boolean) => {
  const s = new Set(readyModels()); on ? s.add(id) : s.delete(id);
  lsSet(LS_READY, JSON.stringify([...s]));
  window.dispatchEvent(new Event(STT_EVENT));
};
export const modelReady = (id = sttPrefs().model) => readyModels().includes(id);

let cache: TextCache;
const getCache = () => cache ||= new TextCache(parse(lsGet(LS_CACHE)) || []);
const saveCache = () => lsSet(LS_CACHE, JSON.stringify(getCache().toJSON()));

// ------------------------------------------------------------------ qurilmadagi model (Web Worker)
// Ishchi alohida oqimda: model yuklanishi va tanish interfeysni qotirmaydi.
const WORKER_SRC = `
let tf, asr, cur = '', dev = '';
async function load(repo, onProgress, wantGpu) {
  tf ||= await import(${JSON.stringify(TF_URL)});
  tf.env.allowLocalModels = false;
  const key = repo + (wantGpu ? '|gpu' : '|cpu');
  if(asr && cur === key) return asr;
  asr = null; cur = '';
  const gpu = !!(wantGpu && self.navigator && navigator.gpu && await navigator.gpu.requestAdapter().catch(() => null));
  const opts = (dev) => ({device: dev, dtype: dev === 'webgpu' ? {encoder_model: 'fp32', decoder_model_merged: 'q4'} : 'q8', progress_callback: onProgress});
  dev = gpu ? 'webgpu' : 'wasm';
  try { asr = await tf.pipeline('automatic-speech-recognition', repo, opts(dev)); }
  catch(e) { if(!gpu) throw e; dev = 'wasm'; asr = await tf.pipeline('automatic-speech-recognition', repo, opts('wasm')); }
  cur = key;
  return asr;
}
self.onmessage = async ({data}) => {
  const {id, type} = data;
  const files = {};
  const onProgress = (p) => {
    if(p && p.file && p.total) { files[p.file] = [p.loaded || 0, p.total]; }
    let a = 0, b = 0; for(const k in files) { a += files[k][0]; b += files[k][1]; }
    if(b) self.postMessage({id, type: 'progress', loaded: a, total: b});
  };
  try {
    const pipe = await load(data.repo, onProgress, data.gpu);
    if(type === 'load') { self.postMessage({id, type: 'done', dev}); return; }
    const opts = data.stream ? {task: 'transcribe'} : {task: 'transcribe', chunk_length_s: 30, stride_length_s: 5, return_timestamps: false};
    if(data.language) opts.language = data.language;
    const out = await pipe(data.audio, opts);
    self.postMessage({id, type: 'done', dev, text: Array.isArray(out) ? out.map((o) => o.text).join(' ') : out.text});
  } catch(e) { self.postMessage({id, type: 'error', error: String(e && e.message || e)}); }
};`;

let worker: Worker | undefined, seq = 0;

const waiting = new Map<number, {resolve: (v: any) => void; reject: (e: any) => void; progress?: (l: number, t: number) => void}>();
function getWorker() {
  if(worker) return worker;
  const url = URL.createObjectURL(new Blob([WORKER_SRC], {type: 'text/javascript'}));
  worker = new Worker(url, {type: 'module'});
  worker.onmessage = ({data}) => {
    const w = waiting.get(data.id); if(!w) return;
    if(data.type === 'progress') { w.progress?.(data.loaded, data.total); return; }
    waiting.delete(data.id);
    data.type === 'error' ? w.reject(new Error(data.error)) : w.resolve(data.text ?? '');
  };
  worker.onerror = (e) => { for(const w of waiting.values()) w.reject(new Error(e.message || 'model kutubxonasi yuklanmadi (cdn.jsdelivr.net ochilmadi)')); waiting.clear(); worker?.terminate(); worker = undefined; };
  return worker;
}
/**
 * Telefonda WebGPU ishlatilmaydi: telefon videokartalarida (Mali, Adreno) Whisper'ning q4 dekoderi buzuq natija beradi
 * (17 soniya gapga «Dh»). Telefonda model protsessorda (WASM, q8) ishlaydi. Majburlash: localStorage toza_stt_gpu = '1' yoki '0'.
 */
const MOBILE = typeof navigator !== 'undefined' && (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || !!(navigator as any).userAgentData?.mobile ||
  (navigator.maxTouchPoints > 0 && (() => { try { return matchMedia('(pointer: coarse)').matches; } catch{ return false; } })()));
const useGpu = () => { const v = lsGet('toza_stt_gpu'); return v === '1' ? true : v === '0' ? false : !MOBILE; };
function ask(msg: any, progress?: (l: number, t: number) => void, transfer: Transferable[] = []): Promise<string> {
  const id = ++seq;
  return new Promise((resolve, reject) => {
    waiting.set(id, {resolve, reject, progress});
    getWorker().postMessage({...msg, gpu: useGpu(), id}, transfer);
  });
}

const repoOf = (id: string) => MODELS.find((m) => m.id === id)!.repo;
/** Modelni yuklab oladi (brauzer keshiga). Keyingi safar internetsiz ishlaydi. */
export async function downloadModel(id: string, progress?: (loaded: number, total: number) => void) {
  await ask({type: 'load', repo: repoOf(id)}, progress);
  markReady(id, true);
}
/** Yuklab olingan modelni o'chiradi (joy bo'shatish). */
export async function deleteModel(id: string) {
  markReady(id, false);
  worker?.terminate(); worker = undefined;
  try {
    const c = await caches.open('transformers-cache');
    const repo = repoOf(id);
    for(const r of await c.keys()) if(r.url.includes('/' + repo + '/')) await c.delete(r);
  } catch{ /* kesh yo'q */ }
}

/** Ovozli faylni 16 kHz mono PCM ga aylantiradi (Whisper shuni kutadi). */
async function decode(blob: Blob): Promise<Float32Array> {
  const buf = await blob.arrayBuffer();
  const Ctx: typeof AudioContext = (window as any).AudioContext || (window as any).webkitAudioContext;
  const ctx = new Ctx();
  let audio: AudioBuffer;
  try { audio = await ctx.decodeAudioData(buf); } finally { ctx.close().catch((): void => undefined); }
  const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(audio.duration * 16000)), 16000);
  const src = off.createBufferSource(); src.buffer = audio; src.connect(off.destination); src.start();
  const out = await off.startRendering();
  return out.getChannelData(0);
}

/** Istalgan ovozni (Blob) shu qurilmada matnga aylantiradi. */
export async function transcribeBlob(blob: Blob): Promise<string> {
  const p = sttPrefs();
  const pcm = await decode(blob);
  const text = await ask({type: 'run', repo: repoOf(p.model), language: whisperLang(p.lang), audio: pcm}, undefined, [pcm.buffer]);
  return cleanText(text);
}

/** 16 kHz PCM bo'lagini shu qurilmada matnga aylantiradi (yozish paytidagi jonli matn uchun, ≤ 30 soniya). */
export async function transcribePcm(pcm: Float32Array): Promise<{text: string; raw: string}> {
  const p = sttPrefs();
  const raw = await ask({type: 'run', stream: true, repo: repoOf(p.model), language: whisperLang(p.lang), audio: pcm}, undefined, [pcm.buffer]);
  return {text: cleanText(raw), raw: String(raw || '')};
}

// ------------------------------------------------------------------ xabardagi tugma
const busy = new Set<string>();
const emit = (peerId: any, mid: number, text: string, pending = false) =>
  (rootScope as any).dispatchEvent('message_transcribed', {peerId, mid, text, pending});

/** Model yuklanmagan bo'lsa: «Matnga aylantirish» oynasini ochamiz (modelni yuklab olish taklifi bilan). */
const needModelHandler = () => { import('./stt-ui').then((m) => m.openSttSettings(true)).catch((): void => undefined); };

async function viaDevice(message: any, key: string) {
  emit(message.peerId, message.mid, '', true);
  const doc = message.media?.document;
  const blob: Blob = await (appDownloadManager as any).downloadMedia({media: doc});
  const text = await transcribeBlob(blob);
  if(text) { getCache().set(key, text); saveCache(); }
  emit(message.peerId, message.mid, text || '', false);
}

async function viaTelegram(message: any): Promise<boolean> {
  try {
    const res = await (rootScope as any).managers.appMessagesManager.transcribeAudio(message);
    const t = trialFrom(res);
    if(t) lsSet(LS_TRIAL, JSON.stringify(t));
    return true;
  } catch(e: any) {
    const type = e?.type || e?.message || '';
    if(isQuotaError(type)) {
      const t = trialState();
      lsSet(LS_TRIAL, JSON.stringify({left: 0, until: t?.until || Math.floor(Date.now() / 1000) + 7 * 86400}));
    }
    return false;
  }
}

/**
 * Telegram'ning o'z qurilmadagi modeli (tweb, 2026-12) bizning tilni biladimi: bilsa ish o'shanga beriladi (tez va bepul).
 * Aks holda (masalan, o'zbekcha yo'q bo'lsa) Toza yo'li qoladi: Telegram'ning bepul urinishlari, keyin Whisper.
 * Foydalanuvchi Toza sozlamasida «Faqat Telegram» yoki «Faqat shu qurilmada»ni tanlagan bo'lsa, shu tanlov ustun.
 */
export async function tozaOwnsTranscription(): Promise<boolean> {
  const p = sttPrefs();
  if(p.engine !== 'auto') return true;
  try {
    const [{resolveTranscriptionRoute}, {getDictationModelLanguages}] = await Promise.all([
      import('@lib/dictation/messageTranscription'), import('@lib/dictation/dictationEngine')
    ]);
    const premium = !!(rootScope as any).getPremium?.();
    if(await resolveTranscriptionRoute(premium) !== 'device') return true;
    const langs: string[] = getDictationModelLanguages();
    return p.lang === 'auto' ? !langs.length : !langs.includes(p.lang);
  } catch{ return true; }
}

/**
 * tweb'ning «matnga aylantirish» tugmasi bosilganda chaqiriladi (patches/0007). true qaytarsa — Toza o'zi bajaradi.
 * Natija `message_transcribed` hodisasi bilan keladi, shuning uchun tugma va matn tweb'dagidek chiziladi.
 */
export function tozaTranscribe(message: any, reset?: () => void): boolean {
  if(!message?.mid || message.media?.document?.type !== 'voice' && message.media?.document?.type !== 'round') return false;
  const key = `${message.peerId}_${message.mid}`;
  const cached = getCache().get(key);
  if(cached) { queueMicrotask(() => emit(message.peerId, message.mid, cached)); return true; }
  if(busy.has(key)) return true;
  busy.add(key);
  const p = sttPrefs();
  const premium = !!(rootScope as any).getPremium?.();
  const pick = (serverFailed = false) => chooseEngine({engine: p.engine, premium, trial: trialState(), now: Date.now() / 1000, modelReady: modelReady(p.model), serverFailed});
  const needModel = () => {
    reset?.();                                             // tugma avvalgi holatiga qaytadi
    needModelHandler();
  };
  (async() => {
    let way = pick();
    if(way === 'telegram') {
      if(await viaTelegram(message)) return;
      way = pick(true);
    }
    if(way === 'need-model') return needModel();
    await viaDevice(message, key);
  })().catch((e) => {
    console.warn('[toza] stt', e);
    emit(message.peerId, message.mid, '', false);
  }).finally(() => busy.delete(key));
  return true;
}
