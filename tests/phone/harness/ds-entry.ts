// Dizayn tizimi sinov sahifasi (ds.html): Toza'ning haqiqiy ds.ts / gestures.ts / mobile.ts (pastki panel) kodi + tweb'ga
// o'xshash soddalashtirilgan chatlar ro'yxati. Sinovlar `window.__tz` orqali boshqaradi.
import {startDs, setDsPrefs, dsPrefs, currentTier, haptic} from '../../../overlay/src/lib/toza/ds';
import {startAnim} from '../../../overlay/src/lib/toza/anim';
import {startMobileNav} from '../../../overlay/src/lib/toza/mobile';
import rootScope from './stubs/rootScope';

// tebranishlarni yozib boramiz (Android Vibration API o'rnida)
const vib: any[] = [];
(navigator as any).vibrate = (p: any) => { vib.push(p); return true; };

const NAMES = ['Aziza', 'Bekzod', 'Dilnoza', 'Jasur', 'Kamola', 'Lola', 'Madina', 'Nodir', 'Otabek', 'Sardor', 'Shahzod', 'Umida', 'Zarina', 'Yusuf'];
const COLORS = ['#ff6b6b', '#4dabf7', '#51cf66', '#fcc419', '#845ef7', '#ff922b', '#20c997'];
const list = document.querySelector('.chatlist')!;
NAMES.forEach((n, i) => {
  const a = document.createElement('a');
  a.className = 'chatlist-chat row';
  a.dataset.peerId = String(100 + i);
  a.href = '#';
  a.addEventListener('click', (e) => { e.preventDefault(); ((window as any).__tzCalls ||= []).push(['open', 100 + i]); });
  const av = document.createElement('div'); av.className = 'avatar' + (i % 3 === 0 ? ' is-online' : ''); av.style.background = COLORS[i % COLORS.length]; av.textContent = n[0];
  const tx = document.createElement('div'); tx.className = 'dialog-tx';
  const b = document.createElement('b'); b.textContent = n;
  const s = document.createElement('span');
  if(i === 1) s.innerHTML = '<span class="peer-typing"><span class="peer-typing-text-dot peer-typing-text-dot-first"></span><span class="peer-typing-text-dot"></span><span class="peer-typing-text-dot peer-typing-text-dot-last"></span></span> yozmoqda';
  else s.textContent = ['Ertaga uchrashamizmi?', 'Rahmat, oldim!', 'Rasmni yubordim', 'Qo\'ng\'iroq qilaman'][i % 4];
  tx.append(b, s);
  a.append(av, tx);
  if(i < 3) { const bd = document.createElement('div'); bd.className = 'dialog-subtitle-badge badge dialog-subtitle-badge-unread'; bd.textContent = String(i + 1); a.append(bd); }
  list.append(a);
});

// tweb'ning kontekst menyusi va toast'i o'rnida (dizayn tizimi ularning ko'rinishini o'zgartiradi)
function openMenu() {
  const o = document.createElement('div'); o.className = 'btn-menu-overlay';
  const m = document.createElement('div'); m.className = 'btn-menu';
  ['Arxivlash', 'Ovozsiz', 'Belgilash', 'O\'chirish'].forEach((t) => { const it = document.createElement('div'); it.className = 'btn-menu-item'; it.textContent = t; m.append(it); });
  o.onclick = () => { m.classList.remove('active'); setTimeout(() => { m.remove(); o.remove(); }, 250); };
  document.body.append(o, m);
  requestAnimationFrame(() => requestAnimationFrame(() => m.classList.add('active')));
}
function toast(text: string) {
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = text;
  document.querySelector('.toasts-container')!.append(t);
  requestAnimationFrame(() => requestAnimationFrame(() => t.classList.add('is-visible')));
}

// tweb'ning xabar o'chirishi (bubbles.ts destroyBubble) qiladigan ishi: xabarni `.bubbles-remover` ga ko'chirib so'ndiradi
function deleteBubble(mid: number) {
  const b = document.querySelector<HTMLElement>(`.bubbles-inner .bubble[data-mid="${mid}"]`)!;
  const r = b.getBoundingClientRect(), rm = document.querySelector<HTMLElement>('.bubbles-remover')!, rr = rm.getBoundingClientRect();
  b.style.cssText = `position: absolute; z-index: 0; left: 0; right: 0; top: ${r.top - rr.top}px; height: ${r.height}px; padding: 0 12px`;
  rm.append(b);
  b.animate([{opacity: 0}], {duration: 300, fill: 'forwards'}).finished.then(() => b.remove());
}
// tweb'ning ChatRecording o'rnida (fx.ts handleSendButtonClick / onCancelRecordClick ni o'raydi)
const rc: any = {active: true, handleSendButtonClick() { this.active = false; ((window as any).__tzCalls ||= []).push(['voice-send']); }, onCancelRecordClick() { this.active = false; ((window as any).__tzCalls ||= []).push(['voice-cancel']); }};
const appImManager = {chat: {peerId: 1, input: {recordingController: rc, btnSend: document.querySelector('.tz-chat .btn-send'), inputContainer: document.querySelector('.tz-chat .chat-input-container')}}};

startDs();
startAnim();
startMobileNav();

(window as any).__tz = {
  ready: true,
  appImManager, rc, deleteBubble,
  rootScope, setDsPrefs, dsPrefs, currentTier, haptic, openMenu, toast, vib,
  calls: () => (window as any).__tzCalls || [],
  theme: () => (window as any).__tzTheme || []
};
