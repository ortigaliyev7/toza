// «Yangiliklar» sinov sahifasi (feed.html): Toza'ning haqiqiy pastki paneli (mobile.ts) va lentasi (feed.ts),
// tweb o'rnida soxta kanallar, postlar va tavsiyalar. Sinovlar `window.__tzFeed` orqali boshqaradi va natijani o'qiydi.
import rootScope from './stubs/rootScope';
import {startMobileNav} from '../../../overlay/src/lib/toza/mobile';
import {openFeed} from '../../../overlay/src/lib/toza/feed';

const NOW = Math.floor(Date.now() / 1000);
const log: [string, any?][] = [];
const photo = (w: number, h: number) => ({_: 'messageMediaPhoto', photo: {_: 'photo', id: String(w * h), sizes: [{_: 'photoSize', type: 'x', w, h}]}});
const video = {_: 'messageMediaDocument', document: {_: 'document', thumbs: [{}], attributes: [{_: 'documentAttributeVideo', w: 1280, h: 720, pFlags: {}}]}};
const LONG = 'Bugungi asosiy yangiliklar:\n' + Array.from({length: 14}, (_, i) => `${i + 1}. Muhim xabar — tafsilotlari bilan uzunroq matn, telefon ekranida qanday sig'ishini tekshirish uchun.`).join('\n');

type Ch = {id: number, title: string, read: number, posts: any[]};
const CHANNELS: Ch[] = [
  {id: 101, title: 'Kun.uz', read: 3, posts: [
    {mid: 5, date: NOW - 120, message: 'Toshkentda bugun havo +5°C, kechqurun yomg\'ir kutilmoqda. https://example.com/ob-havo', views: 15300},
    {mid: 4, date: NOW - 7200, message: LONG, views: 41200},
    {mid: 3, date: NOW - 86400 * 2, message: 'Kecha o\'qilgan post', views: 900}]},
  {id: 102, title: 'Daryo Foto', read: 20, posts: [
    {mid: 22, date: NOW - 600, grouped_id: 'a1', media: photo(1280, 853), message: 'Tog\'lardagi qish: 3 ta surat', views: 8800},
    {mid: 21, date: NOW - 600, grouped_id: 'a1', media: photo(853, 1280)},
    {mid: 20, date: NOW - 600, grouped_id: 'a1', media: photo(1280, 1280)}]},
  {id: 103, title: 'Texnologiya yangiliklari va sharhlar — juda uzun kanal nomi', read: 0, posts: [
    {mid: 9, date: NOW - 3 * 3600, media: video, message: 'Yangi telefonning video sharhi', views: 2_150_000},
    {mid: 8, date: NOW - 3 * 3600 - 5, action: true}]},
  {id: 104, title: 'Musiqa', read: 50, posts: [
    {mid: 50, date: NOW - 26 * 3600, media: {_: 'messageMediaDocument', document: {attributes: [{_: 'documentAttributeAudio', pFlags: {}}]}}, views: 300}]},
  {id: 105, title: 'Eski kanal', read: 1, posts: [{mid: 1, date: NOW - 60 * 86400, message: 'Juda eski post'}]}
];
const RECS = [
  {id: 201, title: 'Sport olami', participants_count: 245_000, post: 'Kecha «Paxtakor» g\'alaba qozondi!'},
  {id: 202, title: 'Kitob dunyosi', participants_count: 12_400, post: 'Haftaning eng yaxshi 5 kitobi'},
  {id: 203, title: 'Oshxona sirlari', participants_count: 980, post: ''}
];
const byPeer = new Map<number, any[]>();
CHANNELS.forEach((c) => byPeer.set(-c.id, c.posts.map((p) => ({_: p.action ? 'messageService' : 'message', ...p}))));
RECS.forEach((r) => byPeer.set(-r.id, r.post ? [{_: 'message', mid: 7, date: NOW - 1800, message: r.post}] : [{_: 'message', mid: 7, date: NOW - 1800, media: photo(800, 600)}]));
const chats = new Map<number, any>();
CHANNELS.forEach((c) => chats.set(c.id, {_: 'channel', id: c.id, title: c.title, pFlags: {broadcast: true}}));
chats.set(301, {_: 'channel', id: 301, title: 'Guruh', pFlags: {megagroup: true}});
RECS.forEach((r) => chats.set(r.id, {_: 'channel', id: r.id, title: r.title, participants_count: r.participants_count, pFlags: {broadcast: true, left: true}}));

const dialogs = [
  ...CHANNELS.map((c) => ({_: 'dialog', peerId: -c.id, top_message: c.posts[0].mid, read_inbox_max_id: c.read, folder_id: 0, index: c.posts[0].date})),
  {_: 'dialog', peerId: -301, top_message: 1, folder_id: 0},
  {_: 'dialog', peerId: 7, top_message: 1, folder_id: 0}
];
let delay = 150;
const wait = () => new Promise((r) => setTimeout(r, delay));
Object.assign(rootScope as any, {myId: 1});
Object.assign((rootScope as any).managers, {
  dialogsStorage: {
    getDialogs: async() => { await wait(); return {dialogs, isEnd: true}; },
    getCachedDialogs: async() => dialogs,
    getFolderUnreadCount: async() => ({unreadUnmutedCount: 3})
  },
  appChatsManager: {
    getChat: async(id: number) => chats.get(id),
    getChannelRecommendations: async() => { await wait(); log.push(['recs']); return {_: 'messages.chats', chats: RECS.map((r) => chats.get(r.id))}; },
    joinChannel: async(id: number) => { await wait(); log.push(['join', id]); chats.get(id).pFlags.left = false; }
  },
  appUsersManager: {getSelf: async() => ({id: 1, first_name: 'Aziz'})},
  appProfileManager: {getProfile: async() => ({})},
  apiManager: {getPeerProfileColors: async() => ({colors: []})},
  appMessagesManager: {
    ...(rootScope as any).managers.appMessagesManager,
    getHistory: async({peerId, limit}: any) => { await wait(); log.push(['history', peerId]); return {history: (byPeer.get(peerId) || []).map((m) => m.mid).slice(0, limit)}; },
    getMessageByPeer: async(peerId: number, mid: number) => (byPeer.get(peerId) || []).find((m) => m.mid === mid)
  }
});

(window as any).__tzGuard = {
  appImManager: {setInnerPeer: (o: any) => log.push(['open', o])},
  // tweb'ning wrapPhoto'si o'rnida: rangli rasm chizadi
  wrapPhoto: ({photo, container, boxWidth, boxHeight}: any) => {
    log.push(['photo', photo?.id || 'doc']);
    const c = document.createElement('canvas'); c.width = boxWidth; c.height = boxHeight;
    const x = c.getContext('2d')!; const gr = x.createLinearGradient(0, 0, boxWidth, boxHeight);
    gr.addColorStop(0, '#0d9488'); gr.addColorStop(1, '#6366f1'); x.fillStyle = gr; x.fillRect(0, 0, boxWidth, boxHeight);
    container.append(c);
  },
  toast: (t: string) => log.push(['toast', t])
};

(window as any).__tzFeed = {log, open: () => openFeed(), setDelay: (ms: number) => { delay = ms; }, ready: true};
const list = document.querySelector('#folders-container .scrollable')!;
for(let i = 0; i < 12; i++) list.insertAdjacentHTML('beforeend', `<div class="chatlist-chat"><i></i><div><b>Chat ${i + 1}</b><small>Oxirgi xabar</small></div></div>`);
startMobileNav();
