// «Tezlik va qulaylik» sinov sahifasi (qulay.html): haqiqiy qulay.ts / livebg.ts / ds.ts / mobile.ts kodi + tweb'ga o'xshash
// chatlar ro'yxati (tweb'dagi klasslar bilan) va bitta ochiq chat. ?delay=N — ro'yxat N ms keyin chiziladi (ilova yuklanishi o'rniga).
import {startDs, setDsPrefs, dsPrefs, currentTier} from '../../../overlay/src/lib/toza/ds';
import {startMobileNav} from '../../../overlay/src/lib/toza/mobile';
import * as q from '../../../overlay/src/lib/toza/qulay';
import * as bg from '../../../overlay/src/lib/toza/livebg';
import rootScope from './stubs/rootScope';
import {appSettings} from './stubs/appSettings';

const vib: any[] = [];
(navigator as any).vibrate = (p: any) => { vib.push(p); return true; };
const opened: number[] = [];
const peerListeners: any[] = [];
const chatEl = document.querySelector<HTMLElement>('.chat.active')!;
const appImManager = {
  chat: {peerId: 100, container: chatEl},
  setInnerPeer: ({peerId}: {peerId: number}) => { opened.push(peerId); appImManager.chat.peerId = peerId; document.body.classList.add('chat-open'); chatEl.querySelector('.topbar')!.textContent = 'Chat ' + peerId; peerListeners.forEach((f) => f(appImManager.chat)); },
  addEventListener: (n: string, f: any) => { if(n === 'peer_changed') peerListeners.push(f); }
};
(window as any).__tzGuard = {appImManager, appSidebarLeft: {inputSearch: {input: document.querySelector('.input-search-input')}}};

const NAMES = ['Aziza', 'Bekzod', 'Dilnoza', 'Jasur', 'Kamola', 'Lola', 'Madina', 'Nodir', 'Otabek', 'Sardor', 'Shahzod', 'Umida', 'Zarina', 'Yusuf', 'Maxfiy chat'];
const COLORS = ['#ff6b6b', '#4dabf7', '#51cf66', '#fcc419', '#845ef7', '#ff922b', '#20c997'];
function renderList() {
  const list = document.querySelector('.chatlist')!;
  NAMES.forEach((n, i) => {
    const a = document.createElement('a');
    a.className = 'chatlist-chat row' + (i === 4 ? ' is-muted' : '') + (n === 'Maxfiy chat' ? ' hidden-chat' : '');
    a.dataset.peerId = String(100 + i);
    a.href = '#';
    a.addEventListener('click', (e) => { e.preventDefault(); appImManager.setInnerPeer({peerId: 100 + i}); });
    const av = document.createElement('div'); av.className = 'avatar'; av.style.background = COLORS[i % COLORS.length]; av.textContent = n[0];
    const tx = document.createElement('div'); tx.className = 'dialog-tx';
    tx.innerHTML = `<div class="dialog-title"><span class="user-title"><span class="peer-title"></span></span><span class="dialog-title-details"><span class="message-time">1${i % 10}:0${i % 6}</span></span></div><div class="dialog-subtitle"><span class="msg"></span><div class="dialog-subtitle-badge badge dialog-subtitle-badge-unread${i < 3 || i === 4 ? ' unread' : ''}">${i + 1}</div></div>`;
    tx.querySelector('.peer-title')!.textContent = n;
    tx.querySelector('.msg')!.textContent = ['Ertaga uchrashamizmi?', 'Rahmat, oldim!', 'Rasmni yubordim', 'Qo\'ng\'iroq qilaman'][i % 4];
    a.append(av, tx);
    list.append(a);
  });
}
const delay = Number(new URLSearchParams(location.search).get('delay') || 0);
setTimeout(() => {
  renderList();
  startDs();
  startMobileNav();
  q.startQulay();
  (window as any).__tz = {
    ready: true, rootScope, appSettings, vib, opened, q, bg, setDsPrefs, dsPrefs, currentTier,
    settings: () => (window as any).__tzSettings || [],
    snapShown: () => (window as any).__tzSnapShown || 0
  };
}, delay);
