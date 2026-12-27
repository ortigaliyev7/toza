// Tozachi stikerlari: sizning Tozachingizning holatlaridan Telegram stikerlar to'plami yaratiladi (stickers.createStickerSet,
// foydalanuvchilar ham chaqira oladi). To'plam Telegram'da sizga tegishli bo'ladi: Toza'si yo'q odamlar ham ko'radi va qo'shib oladi.
// Rasmlar shu brauzerda chiziladi (SVG → 512×512 WebP/PNG), Telegram'ga sizning akkauntingiz orqali yuklanadi.
import rootScope from '@lib/rootScope';
import {stateDef} from './mascot-core';
import type {Look, StateName} from './mascot-core';
import {FRAME, ready3d, still3d} from './mascot-3d';
import {FACE_PARTS} from './mascot-svg';
import {View} from './mascot';
import {MASCOT_CSS} from './mascot-css';

export const STICKERS: [StateName, string][] = [
  ['greet', '👋'], ['emo_happy', '😊'], ['emo_love', '❤️'], ['emo_excited', '🤩'], ['emo_sad', '😢'], ['emo_surprised', '😮'],
  ['emo_thinking', '🤔'], ['emo_angry', '😠'], ['emo_sleepy', '😴'], ['emo_confused', '😵'], ['send', '🚀'], ['clean', '🧹'],
  ['success', '✅'], ['heart', '💚'], ['together', '🎉'], ['typing', '💻']
];
// stikerda animatsiya yo'q: harakat «eng yorqin» pozada to'xtatiladi
const STILL = `.tzc *{animation:none!important;transition:none!important}
.tzc[data-motion="wave"] .tzc-arm-r{transform:rotate(-140deg)}
.tzc[data-motion="throw"] .tzc-arm-r{transform:rotate(-100deg)}
.tzc[data-motion="throw"] .tzc-plane,.tzc[data-motion="throw"] .tzc-fly{transform:translate(4px,-6px)}
.tzc[data-motion="jump"] .tzc-root,.tzc[data-motion="spin"] .tzc-root{transform:translateY(-6px)}
.tzc-shadow{display:none}`;

/** Bitta holatning mustaqil SVG'si (CSS ichida). */
export function stickerSvg(look: Look, state: StateName): string {
  const v = new View(look);
  v.el.classList.add('tzc-static');
  v.set(state, true);
  const inner = v.el.querySelector('svg')!.innerHTML;
  const attrs = Object.entries(v.el.dataset).map(([k, val]) => `data-${k}="${val}"`).join(' ');
  const vars = v.el.getAttribute('style') || '';
  return `<svg xmlns="http://www.w3.org/2000/svg" class="tzc-svg" viewBox="-6 -4 132 140" width="512" height="512"><style>${MASCOT_CSS}${STILL}</style>` +
    `<g class="tzc" ${attrs} style="${vars.replace(/"/g, '\'')}">${inner}</g></svg>`;
}

/** 3D stiker: personaj 512×512 maydonni to'ldiradi (atrofidagi bo'sh joy kesiladi). */
function sticker3d(look: Look, state: StateName): HTMLCanvasElement | null {
  if(!ready3d()) return null;
  const d = stateDef(state), f = FACE_PARTS[d.face], side = 760;
  const src = still3d({look, motion: d.motion, prop: d.prop, eyes: f.eyes, mouth: f.mouth === 'base' ? look.mouth : f.mouth, brows: f.brows, cheeks: !!f.cheeks, lid: !!f.lid, micro: '', sleep: false}, side);
  if(!src) return null;
  const g0 = src.getContext('2d')!, px = g0.getImageData(0, 0, src.width, src.height).data;
  let x0 = src.width, y0 = src.height, x1 = 0, y1 = 0;
  for(let y = 0; y < src.height; y += 2) for(let x = 0; x < src.width; x += 2) if(px[(y * src.width + x) * 4 + 3] > 12) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const s = Math.max(x1 - x0, y1 - y0, side / FRAME.h) + 8, c = document.createElement('canvas');
  c.width = c.height = 512;
  c.getContext('2d')!.drawImage(src, (x0 + x1 - s) / 2, (y0 + y1 - s) / 2, s, s, 0, 0, 512, 512);
  return c;
}
async function toBlob(c: HTMLCanvasElement): Promise<{blob: Blob; mime: string}> {
  const mime = c.toDataURL('image/webp').startsWith('data:image/webp') ? 'image/webp' : 'image/png';
  const blob = await new Promise<Blob>((ok, bad) => c.toBlob((b) => b ? ok(b) : bad(new Error('canvas')), mime, 0.95));
  return {blob, mime};
}
async function stickerImage(look: Look, state: StateName) {
  const c = sticker3d(look, state);
  await new Promise((r) => setTimeout(r));                                      // 16 ta rasm ketma-ket chizilganda sahifa qotmasin
  return c ? toBlob(c) : toImage(stickerSvg(look, state));
}

async function toImage(svg: string): Promise<{blob: Blob; mime: string}> {
  const img = new Image();
  img.decoding = 'async';
  const url = URL.createObjectURL(new Blob([svg], {type: 'image/svg+xml'}));
  try {
    await new Promise<void>((ok, bad) => { img.onload = () => ok(); img.onerror = () => bad(new Error('svg')); img.src = url; });
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    c.getContext('2d')!.drawImage(img, 0, 0, 512, 512);
    return await toBlob(c);
  } finally { URL.revokeObjectURL(url); }
}
export async function stickerPreviews(look: Look): Promise<string[]> {
  const out: string[] = [];
  for(const [s] of STICKERS) out.push(URL.createObjectURL((await stickerImage(look, s)).blob));
  return out;
}

const LS = 'toza_mascot_stickers';
export const savedPack = (): {short: string; at: number} | null => { try { return JSON.parse(localStorage.getItem(LS) || 'null'); } catch{ return null; } };
export const packUrl = (short: string) => `https://t.me/addstickers/${short}`;

/** To'plamni yaratadi. Qaytaradi: short_name. `progress(i, n)` — nechtasi tayyor. */
export async function createPack(look: Look, title: string, progress: (i: number, n: number) => void): Promise<string> {
  const mgr = (rootScope as any).managers;
  const items: any[] = [];
  for(let i = 0; i < STICKERS.length; i++) {
    const [state, emoji] = STICKERS[i];
    const {blob, mime} = await stickerImage(look, state);
    const name = `tozachi-${i + 1}.${mime === 'image/webp' ? 'webp' : 'png'}`;
    const file = await mgr.apiFileManager.upload({file: blob, fileName: name});
    const media: any = await mgr.apiManager.invokeApi('messages.uploadMedia', {
      peer: {_: 'inputPeerSelf'},
      media: {_: 'inputMediaUploadedDocument', file, mime_type: mime, attributes: [{_: 'documentAttributeFilename', file_name: name}, {_: 'documentAttributeImageSize', w: 512, h: 512}]}
    });
    const d = media?.document;
    if(!d?.id) throw new Error('upload');
    items.push({_: 'inputStickerSetItem', document: {_: 'inputDocument', id: d.id, access_hash: d.access_hash, file_reference: d.file_reference}, emoji});
    progress(i + 1, STICKERS.length);
  }
  for(let attempt = 0; attempt < 3; attempt++) {
    const short = 'tozachi_' + Math.random().toString(36).slice(2, 10).replace(/^[0-9]+/, '') + Date.now().toString(36).slice(-4);
    try {
      await mgr.apiManager.invokeApi('stickers.createStickerSet', {user_id: {_: 'inputUserSelf'}, title: title.slice(0, 64) || 'Tozachi', short_name: short.replace(/_+/g, '_'), stickers: items, software: 'Toza'});
      localStorage.setItem(LS, JSON.stringify({short: short.replace(/_+/g, '_'), at: Date.now()}));
      return short.replace(/_+/g, '_');
    } catch(e: any) {
      if(String(e?.type || '') !== 'PACK_SHORT_NAME_OCCUPIED') throw e;
    }
  }
  throw new Error('PACK_SHORT_NAME_OCCUPIED');
}
