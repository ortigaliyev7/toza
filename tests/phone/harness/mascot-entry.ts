// Tozachi sinov sahifasi (mascot.html): Toza'ning haqiqiy mascot.ts / mascot-core / mascot-svg / mascot-ui kodi + tweb'ga o'xshash
// soddalashtirilgan chat. Telegram serveri o'rniga: `messages.setTyping` so'rovi sinov tomonidan ikkinchi foydalanuvchi sahifasiga
// `updateUserTyping` (tweb'dagi `peer_typings` hodisasi) bo'lib yetkaziladi. Ya'ni yuborish/qabul qilish kodi haqiqiy, faqat tarmoq soxta.
import {dayKey} from '../../../overlay/src/lib/toza/mascot-core';
import {startMascot, tozachi, setMascotPrefs, mascotPrefs, syncLog} from '../../../overlay/src/lib/toza/mascot';
import {openMascotSettings} from '../../../overlay/src/lib/toza/mascot-ui';
import rootScope from './stubs/rootScope';

const q = new URLSearchParams(location.search);
const me = Number(q.get('me') || 1), peer = Number(q.get('peer') || (me === 1 ? 2 : 1));
const NAMES: Record<number, string> = {1: 'Aziza', 2: 'Bekzod', 3: 'Guruh: Do\'stlar'};
(rootScope as any).myId = me;
// Yangi o'rnatishda Tozachi o'chiq; sinovlar uchun yoqilgan holda boshlaymiz (?yangi=1 — haqiqiy yangi o'rnatish)
// Kunlik salom va bayram tabrigi hodisalar sinoviga aralashmasin (?salom=1 — odatdagidek salomlashadi)
if(!q.get('salom')) localStorage.setItem('toza_mascot_hello', dayKey(new Date()));
if(!q.get('yangi') && !localStorage.getItem('toza_mascot')) localStorage.setItem('toza_mascot', JSON.stringify({behavior: {on: true, ...(q.get('qachon') ? {where: q.get('qachon')} : {})}}));

// ---- tweb appImManager o'rnida: peer_changed
const imListeners: ((c: any) => void)[] = [];
const appImManager = {chat: {peerId: 0}, addEventListener: (n: string, f: any) => { if(n === 'peer_changed') imListeners.push(f); }};
const tz: any = (window as any).__tz = {appImManager};

// ---- chatlar ro'yxati
const list = document.querySelector('.chatlist')!;
[peer, 3, 4, 5, 6, 7, 8, 9].forEach((id, i) => {
  const a = document.createElement('a');
  a.className = 'chatlist-chat'; a.href = '#'; a.dataset.peerId = String(id);
  const name = NAMES[id] || ['Dilnoza', 'Jasur', 'Kamola', 'Lola', 'Madina', 'Nodir'][i % 6];
  a.innerHTML = `<div class="avatar" style="background:${['#ff6b6b', '#4dabf7', '#51cf66', '#fcc419', '#845ef7'][i % 5]}">${name[0]}</div><div class="dialog-tx"><b>${name}</b><span>${['Salom!', 'Ertaga uchrashamizmi?', 'Rahmat'][i % 3]}</span></div>`;
  a.onclick = (e) => { e.preventDefault(); openChat(id); };
  list.append(a);
});

const chat = document.querySelector<HTMLElement>('.chat')!;
const inner = document.querySelector<HTMLElement>('.bubbles-inner')!;
const input = document.querySelector<HTMLElement>('.input-message-input')!;
let mid = 100;
function openChat(id: number) {
  appImManager.chat.peerId = id;
  document.getElementById('peer-name')!.textContent = NAMES[id] || 'Chat ' + id;
  inner.replaceChildren();
  addBubble('Salom! Qalaysan?', false);
  chat.classList.add('active');
  document.body.classList.remove('is-left-column-shown');
  imListeners.forEach((f) => f({peerId: id}));
}
function back() {
  document.body.classList.add('is-left-column-shown');
  document.body.classList.remove('is-right-column-shown');
  if(innerWidth > 600) { chat.classList.remove('active'); appImManager.chat.peerId = 0; imListeners.forEach((f) => f({peerId: 0})); }
}
document.getElementById('back')!.onclick = back;
function addBubble(text: string, out: boolean) {
  const b = document.createElement('div');
  b.className = 'bubble' + (out ? ' is-out' : '');
  b.dataset.mid = String(++mid);
  b.textContent = text;
  inner.append(b);
  inner.parentElement!.scrollTop = 1e9;
  return mid;
}
function type(text: string) {
  input.textContent = text;
  input.dispatchEvent(new InputEvent('input', {bubbles: true}));
}
function send() {
  const text = input.textContent || '';
  if(!text) return;
  const m = addBubble(text, true);
  input.textContent = '';
  input.dispatchEvent(new InputEvent('input', {bubbles: true}));
  rootScope.dispatchEvent('history_append', {message: {mid: m, peerId: appImManager.chat.peerId, pFlags: {out: true}}});
  relay({t: 'msg', from: me, to: appImManager.chat.peerId, text});
}
document.querySelector<HTMLButtonElement>('.btn-send')!.onclick = send;
input.addEventListener('keydown', (e) => { if(e.key === 'Enter') { e.preventDefault(); send(); } });
function incoming(from: number, text: string) {
  if(appImManager.chat.peerId === from) addBubble(text, false);
  rootScope.dispatchEvent('history_append', {message: {mid: ++mid, peerId: from, pFlags: {}}});
}

// ---- «Telegram serveri»: ikki sahifa orasida
const managers = (rootScope as any).managers;
managers.appPeersManager = {getInputPeerById: async(id: number) => ({_: 'inputPeerUser', user_id: id, access_hash: '0'})};
const sent: any[] = (window as any).__tgSent = [];
let docId = 1000;
managers.apiFileManager = {upload: async({file, fileName}: any) => ({_: 'inputFile', id: String(++docId), parts: 1, name: fileName, size: file.size, mime: file.type})};
managers.apiManager.invokeApi = async(method: string, params: any) => {
  sent.push([method, params]);
  if(method === 'messages.uploadMedia') return {_: 'messageMediaDocument', document: {_: 'document', id: String(++docId), access_hash: '1', file_reference: new Uint8Array(1), mime_type: params.media.mime_type}};
  if(method === 'stickers.createStickerSet') return {_: 'messages.stickerSet', set: {short_name: params.short_name}};
  if(method !== 'messages.setTyping') throw {type: 'METHOD_NOT_STUBBED'};
  if((window as any).__tgFlood) { const n = (window as any).__tgFlood; (window as any).__tgFlood = 0; throw {type: 'FLOOD_WAIT_' + n}; }
  relay({t: 'typing', from: me, to: params.peer.user_id, action: params.action});
  return true;
};
const bc = 'BroadcastChannel' in window ? new BroadcastChannel('tozachi-sinov') : null;
function relay(msg: any) {
  if((window as any).__tgSend) (window as any).__tgSend(msg);       // Playwright: boshqa brauzer kontekstidagi sahifaga
  else bc?.postMessage(msg);                                        // qo'lda sinash: bir brauzerdagi ikki tab
}
function deliver(msg: any) {
  if(msg.to !== me) return;
  if(msg.t === 'typing') rootScope.dispatchEvent('peer_typings', {peerId: msg.from, typings: [{userId: msg.from, action: msg.action}]});
  if(msg.t === 'msg') incoming(msg.from, msg.text);
}
if(bc) bc.onmessage = (e) => deliver(e.data);
(window as any).__tgDeliver = deliver;

Object.assign(tz, {
  openChat, back, type, send, incoming,
  del: () => { inner.lastElementChild?.remove(); rootScope.dispatchEvent('history_delete', {peerId: appImManager.chat.peerId, msgs: new Set([mid])}); },
  edit: () => { const b = inner.querySelector<HTMLElement>('.bubble.is-out:last-of-type') || inner.lastElementChild as HTMLElement; if(b) b.textContent += ' (tahrirlandi)'; rootScope.dispatchEvent('message_edit', {peerId: appImManager.chat.peerId, mid, message: {mid, pFlags: {out: true}, edit_date: Math.floor(Date.now() / 1000)}}); },
  offline: () => window.dispatchEvent(new Event('offline')),
  online: () => window.dispatchEvent(new Event('online')),
  profile: (on: boolean) => document.body.classList.toggle('is-right-column-shown', on),
  settings: (on: boolean) => document.querySelector('.settings-container')!.classList.toggle('active', on),
  search: (on: boolean) => { const i = document.querySelector<HTMLInputElement>('.input-search input')!; if(on) { i.focus(); i.value = 'Bek'; i.dispatchEvent(new InputEvent('input', {bubbles: true})); } else i.blur(); },
  backup: (phase: string) => window.dispatchEvent(new CustomEvent('toza-backup', {detail: {phase}})),
  error: () => rootScope.dispatchEvent('message_error', {peerId: appImManager.chat.peerId, error: {type: 'TEST'}}),
  rec: (on: boolean) => {
    if(!on) { window.dispatchEvent(new CustomEvent('toza-rec', {detail: {phase: 'stop'}})); return; }
    const ctx = new AudioContext(); const osc = ctx.createOscillator(); const g = ctx.createGain(); g.gain.value = 0.8; osc.connect(g); const dest = ctx.createMediaStreamDestination(); g.connect(dest); osc.start();
    const src = ctx.createMediaStreamSource(dest.stream);
    window.dispatchEvent(new CustomEvent('toza-rec', {detail: {phase: 'start', source: src}}));
  },
  cleanup: (n: number) => { window.dispatchEvent(new CustomEvent('tozachi', {detail: {type: 'cleanup', phase: 'start'}})); setTimeout(() => window.dispatchEvent(new CustomEvent('tozachi', {detail: {type: 'cleanup', phase: 'done', n, text: n + ' ta kontakt o\'chirildi.'}})), 1200); },
  setPrefs: setMascotPrefs, prefs: mascotPrefs, openSettings: openMascotSettings,
  m: () => tozachi(),
  snap: () => {
    const c: any = tozachi();
    const actor = (a: HTMLElement | null) => a ? {state: (a.querySelector('.tzc') as HTMLElement).dataset.state, face: (a.querySelector('.tzc') as HTMLElement).dataset.face,
      prop: (a.querySelector('.tzc') as HTMLElement).dataset.prop, motion: (a.querySelector('.tzc') as HTMLElement).dataset.motion, gone: a.classList.contains('tzc-gone'), rect: a.getBoundingClientRect().toJSON()} : null;
    return {screen: c.screen, mine: actor(c.mineActor), peer: actor(c.peerActor), log: syncLog.slice(), sent: sent.length};
  },
  ready: true
});
if(q.get('chat')) openChat(Number(q.get('chat')));
startMascot();
