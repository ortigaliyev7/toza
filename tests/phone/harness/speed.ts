// Tezlik sahifasi: Toza'ning haqiqiy arxivi (idb.ts, brauzerning IndexedDB'si) va chatni oldindan yuklash (fastopen.ts).
// Sinovlar `window.__speed` orqali boshqaradi: arxivni to'ldiradi, chat ochilganda Toza qiladigan o'qishni oldingi va yangi usulda o'lchaydi.
import {IdbStore} from '../../../overlay/src/lib/toza/idb';
import {isBlobKey, type ArchivedMessage} from '../../../overlay/src/lib/toza/core';
import {startFastOpen, warmPeer} from '../../../overlay/src/lib/toza/fastopen';
import rootScope from './stubs/rootScope';

const store = new IdbStore();

/** Arxivni to'ldiradi: `chats` ta chatda jami `texts` ta matn (har 10-si o'chirilgan, har 15-si tahrirlangan) va `parts` ta fayl bo'lagi (~930 KB base64). */
async function seed({texts, chats, parts}: {texts: number; chats: number; parts: number}) {
  const now = Date.now();
  for(let i = 0; i < texts; i++) {
    const peerId = String(1000 + (i % chats)), mid = i + 1;
    await store.put({k: `${peerId}:${mid}`, peerId, mid, date: 1_700_000_000 + i, text: 'Salom, bu sinov xabari ' + i + ' — '.repeat(8), u: now,
      ...(i % 10 === 0 ? {deleted: 1_700_100_000} : {}), ...(i % 15 === 0 ? {edits: [{t: 1_700_000_000, text: 'eski ' + i}]} : {})}, false);
  }
  const b64 = 'A'.repeat(933_000);
  for(let i = 0; i < parts; i++) {
    const peerId = String(1000 + (i % chats));
    await store.put({k: `m:${peerId}:${900000 + i}:0`, peerId, mid: 900000 + i, date: 1_700_000_000, text: '', u: now,
      media: {kind: 'photo', mime: 'image/jpeg', dur: 0, i: 0, n: 1, b64}}, false);
  }
}

/** Ish davomida sahifa eng uzoq qancha «qotdi» (kadrlar orasidagi eng katta oraliq). */
async function measure(fn: () => Promise<unknown>) {
  let last = performance.now(), worst = 0, run = true;
  const tick = () => { const t = performance.now(); worst = Math.max(worst, t - last); last = t; if(run) requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  await new Promise((r) => requestAnimationFrame(r));
  last = performance.now();
  const t0 = performance.now();
  await fn();
  const ms = performance.now() - t0;
  await new Promise((r) => requestAnimationFrame(r));
  run = false;
  return {ms: Math.round(ms), freeze: Math.round(worst)};
}

// Chat ochilganda Toza qiladigan o'qish: belgi («O'chirilgan: N»), ko'lankalar, tahrir tarixi.
// Oldin: har biri butun arxivni o'qirdi (3 marta). Endi: shu chatning matn yozuvlari, bir marta.
const oldWay = async(peer: string) => {
  const badge = (await store.all()).filter((m) => m.peerId === peer && m.deleted && !isBlobKey(m.k)).length;
  const ghosts = (await store.all()).filter((m) => m.peerId === peer && m.deleted && !m.out && !isBlobKey(m.k)).length;
  const edits = (await store.all()).filter((m) => m.peerId === peer && m.edits?.length && !isBlobKey(m.k)).length;
  return {badge, ghosts, edits};
};
const newWay = async(peer: string) => {
  const rows: ArchivedMessage[] = await store.forPeer(peer);
  return {badge: rows.filter((m) => m.deleted).length, ghosts: rows.filter((m) => m.deleted && !m.out).length, edits: rows.filter((m) => m.edits?.length).length};
};

// ---- Chatni oldindan yuklash: tweb ishchisi o'rnida soxta menejer. Xotirada bo'lmasa «server» `rtt` ms javob beradi.
const net = {rtt: 300, calls: [] as any[]};
const cache = new Set<number>();
Object.assign((rootScope as any).managers, {
  appPeersManager: {isForum: async() => false},
  appMessagesManager: {
    ...(rootScope as any).managers.appMessagesManager,
    getDialogOnly: async(peerId: number) => ({peerId, unread_count: 0, read_inbox_max_id: 10, top_message: 10}),
    getHistory: async(o: any) => {
      net.calls.push(o);
      if(!cache.has(o.peerId)) { await new Promise((r) => setTimeout(r, net.rtt)); cache.add(o.peerId); }
      return {history: [10, 9, 8], count: 3};
    }
  }
});
/** tweb kabi: chat bosilganda (sichqoncha bosilishi / barmoq ko'tarilishi) tarixni so'raydi va chizadi. Qaytaradi: bosishdan chizilgunicha ms. */
const opened: {peerId: number; ms: number}[] = [];
document.addEventListener('click', async(e) => {
  const li = (e.target as Element).closest<HTMLElement>('.chatlist-chat');
  if(!li) return;
  const t0 = performance.now(), peerId = Number(li.dataset.peerId);
  await (rootScope as any).managers.appMessagesManager.getHistory({peerId, limit: 40});
  opened.push({peerId, ms: Math.round(performance.now() - t0)});
});

(window as any).__speed = {
  store, seed, measure, oldWay, newWay, net, cache, opened, warmPeer, startFastOpen,
  clearIdb: () => new Promise((r) => { const q = indexedDB.deleteDatabase('toza-archive'); q.onsuccess = q.onerror = q.onblocked = () => r(null); }),
  ready: true
};
