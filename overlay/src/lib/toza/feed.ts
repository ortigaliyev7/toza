// «Yangiliklar» lentasi (hamma uchun bepul, server kerak emas — hammasi Telegram API orqali):
//  - «Obunalar»: a'zo bo'lgan kanallarning yangi postlari bitta lentada (albomlar birlashtiriladi, o'qilmaganlari belgilanadi);
//  - «Siz uchun»: Telegram'ning o'xshash kanal tavsiyalari (channels.getChannelRecommendations) va har birining oxirgi posti.
// Postni bossangiz kanal o'sha post joyida ochiladi. Rasmlar ko'rinishga kelganda yuklanadi (lenta yengil qoladi).
import rootScope from '@lib/rootScope';
import {hotReloadGuard} from '@lib/solidjs/hotReloadGuardProvider';
import {getMiddleware} from '@helpers/middleware';
import {icon} from './icons';
import {pickChannels, mergePosts, postTime, shortCount, mediaLabel, mediaSize, fitBox} from './feed-core';
import type {ChannelInfo, RawPost, FeedPost} from './feed-core';

const g = () => hotReloadGuard as any;
const mgr = () => (rootScope as any).managers;
const h = (tag: string, cls = '', ...kids: (Node | string)[]) => { const el = document.createElement(tag); if(cls) el.className = cls; kids.forEach((k) => el.append(k)); return el; };
const btn = (cls: string, ...kids: (Node | string)[]) => { const b = h('button', cls, ...kids) as HTMLButtonElement; b.type = 'button'; return b; };

const BATCH = 20;             // bir yuklashda nechta kanal o'qiladi
const PER_CHANNEL = 6;        // har kanaldan nechta oxirgi xabar
const MAX_AGE_DAYS = 14;      // undan eski postlar lentaga kirmaydi
const PARALLEL = 4;
const TAB_LS = 'toza_feed_tab';

const CSS = `
.tz-fd{position:absolute;inset:0;z-index:4;display:flex;flex-direction:column;background:var(--background-color,#f4f4f5);color:var(--primary-text-color,#000);font-family:var(--font-regular,system-ui,-apple-system,Roboto,sans-serif)}
.tz-fd.tz-fd-fixed{position:fixed;z-index:999;max-width:520px;margin:0 auto;box-shadow:0 0 40px rgba(0,0,0,.3)}
.tz-fd-head{flex:none;display:flex;align-items:center;gap:6px;padding:8px 8px 6px;background:var(--surface-color,#fff);box-shadow:0 1px 0 var(--border-color,rgba(127,127,127,.15))}
.tz-fd-head h2{flex:1;margin:0 4px;font:600 19px/1.2 var(--font-regular,system-ui,-apple-system,Roboto,sans-serif);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tz-fd-ib{flex:none;width:40px;height:40px;border:0;border-radius:50%;background:none;color:var(--secondary-text-color,#707579);display:grid;place-items:center;cursor:pointer}
.tz-fd-ib:active{background:color-mix(in srgb,var(--primary-color,#3390ec) 14%,transparent)}
.tz-fd-ib.tz-spin svg{animation:tzfdspin .8s linear infinite}
@keyframes tzfdspin{to{transform:rotate(360deg)}}
.tz-fd-seg{flex:none;display:flex;gap:4px;margin:8px 12px 4px;padding:3px;border-radius:14px;background:color-mix(in srgb,var(--secondary-text-color,#707579) 14%,transparent)}
.tz-fd-seg button{flex:1;min-width:0;height:36px;border:0;border-radius:11px;background:none;color:var(--secondary-text-color,#707579);font:600 14px var(--font-regular,system-ui,-apple-system,Roboto,sans-serif);cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tz-fd-seg button.on{background:var(--surface-color,#fff);color:var(--primary-text-color,#000);box-shadow:0 1px 4px rgba(0,0,0,.14)}
.tz-fd-list{flex:1;overflow-y:auto;overscroll-behavior:contain;padding:6px 0 calc(96px + env(safe-area-inset-bottom,0px))}
html:not(.tz-tabbar-on) .tz-fd-list{padding-bottom:24px}
.tz-fd-card{display:block;width:calc(100% - 20px);box-sizing:border-box;margin:8px 10px;padding:12px 14px;border:0;border-radius:18px;background:var(--surface-color,#fff);color:inherit;text-align:start;font:inherit;cursor:pointer;position:relative;-webkit-tap-highlight-color:transparent}
.tz-fd-card:active{filter:brightness(.97)}
.tz-fd-top{display:flex;align-items:center;gap:10px;min-width:0}
.tz-fd-top .avatar,.tz-fd-ph{width:38px!important;height:38px!important;--size:38px;font-size:15px;flex:none}
.tz-fd-ph{border-radius:50%;display:grid;place-items:center;color:#fff;font-weight:700;background:var(--primary-color,#3390ec)}
.tz-fd-who{flex:1;min-width:0}
.tz-fd-name{font-weight:600;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tz-fd-time{font-size:13px;color:var(--secondary-text-color,#707579)}
.tz-fd-dot{flex:none;width:9px;height:9px;border-radius:50%;background:var(--primary-color,#3390ec)}
.tz-fd-text{margin-top:8px;font-size:15px;line-height:1.4;white-space:pre-wrap;word-break:break-word;overflow-wrap:anywhere;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:8;overflow:hidden}
.tz-fd-text.open{display:block}
.tz-fd-text a{color:var(--primary-color,#3390ec)}
.tz-fd-more{border:0;background:none;padding:4px 0 0;color:var(--primary-color,#3390ec);font:600 14px var(--font-regular,system-ui,-apple-system,Roboto,sans-serif);cursor:pointer}
.tz-fd-media{margin:10px -14px 0;position:relative;overflow:hidden;background:color-mix(in srgb,var(--secondary-text-color,#707579) 14%,transparent);display:flex;align-items:center;justify-content:center}
.tz-fd-media>.media-container,.tz-fd-media>div{width:100%!important;height:100%!important}
.tz-fd-media img,.tz-fd-media canvas,.tz-fd-media video{width:100%;height:100%;object-fit:cover;display:block}
.tz-fd-badge{position:absolute;left:10px;bottom:10px;z-index:1;padding:3px 9px;border-radius:12px;background:rgba(0,0,0,.55);color:#fff;font:600 12.5px var(--font-regular,system-ui,-apple-system,Roboto,sans-serif)}
.tz-fd-chip{display:inline-flex;align-items:center;gap:6px;margin-top:8px;padding:6px 12px;border-radius:14px;background:color-mix(in srgb,var(--primary-color,#3390ec) 12%,transparent);color:var(--primary-color,#3390ec);font:600 13.5px var(--font-regular,system-ui,-apple-system,Roboto,sans-serif)}
.tz-fd-foot{display:flex;align-items:center;gap:6px;margin-top:8px;font-size:13px;color:var(--secondary-text-color,#707579)}
.tz-fd-note{margin:28px 24px;text-align:center;color:var(--secondary-text-color,#707579);font-size:15px;line-height:1.45}
.tz-fd-note b{display:block;color:var(--primary-text-color,#000);font-size:17px;margin-bottom:6px}
.tz-fd-load{display:block;margin:12px auto;min-width:180px;height:44px;padding:0 20px;border:0;border-radius:22px;background:color-mix(in srgb,var(--primary-color,#3390ec) 14%,transparent);color:var(--primary-color,#3390ec);font:600 15px var(--font-regular,system-ui,-apple-system,Roboto,sans-serif);cursor:pointer}
.tz-fd-load:disabled{opacity:.6}
.tz-fd-skel{height:120px;margin:8px 10px;border-radius:18px;background:linear-gradient(90deg,var(--surface-color,#fff) 30%,color-mix(in srgb,var(--secondary-text-color,#707579) 10%,var(--surface-color,#fff)) 50%,var(--surface-color,#fff) 70%);background-size:300% 100%;animation:tzfdsk 1.2s ease-in-out infinite}
@keyframes tzfdsk{from{background-position:100% 0}to{background-position:0 0}}
.tz-fd-rec{display:flex;align-items:center;gap:12px}
.tz-fd-rec .avatar,.tz-fd-rec .tz-fd-ph{width:50px!important;height:50px!important;--size:50px;font-size:19px}
.tz-fd-join{flex:none;height:36px;padding:0 16px;border:0;border-radius:18px;background:var(--primary-color,#3390ec);color:#fff;font:600 14px var(--font-regular,system-ui,-apple-system,Roboto,sans-serif);cursor:pointer}
.tz-fd-join.done{background:color-mix(in srgb,var(--primary-color,#3390ec) 14%,transparent);color:var(--primary-color,#3390ec)}
.tz-fd-prev{margin-top:10px;padding-top:10px;border-top:1px solid var(--border-color,rgba(127,127,127,.15));font-size:14px;line-height:1.4;color:var(--secondary-text-color,#707579);display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden;word-break:break-word}
`;
function ensureCss() {
  if(document.getElementById('tz-fd-style')) return;
  const s = document.createElement('style'); s.id = 'tz-fd-style'; s.textContent = CSS; document.head.append(s);
}

// ---------------------------------------------------------------- Telegram'dan ma'lumot
const muted = (s: any) => s?._ === 'peerNotifySettings' && (!!s.silent || (s.mute_until !== undefined && s.mute_until * 1000 > Date.now()));

/** A'zo bo'lgan kanallar (asosiy va arxiv papkasi), eng oxirgi post qo'yganlari birinchi. */
async function loadChannels(): Promise<ChannelInfo[]> {
  const m = mgr();
  for(const filterId of [0, 1]) {
    let offsetIndex: number | undefined;
    for(let p = 0; p < 5; p++) {
      const r = await m.dialogsStorage.getDialogs({filterId, offsetIndex, limit: 100}).catch((): any => undefined);
      const ds: any[] = r?.dialogs || [];
      if(r?.isEnd || !ds.length) break;
      const idx = Math.min(...ds.map((d) => d[`index_${filterId}`] ?? d.index ?? Infinity));
      if(!isFinite(idx) || idx === offsetIndex) break;
      offsetIndex = idx;
    }
  }
  const dialogs: any[] = await m.dialogsStorage.getCachedDialogs(true) || [];
  const out: ChannelInfo[] = [];
  for(const d of dialogs) {
    const peerId = Number(d?.peerId);
    if(!peerId || peerId > 0 || d._ !== 'dialog') continue;
    const chat = await m.appChatsManager.getChat(-peerId).catch((): any => undefined);
    if(!chat || chat._ !== 'channel' || chat.pFlags?.megagroup || chat.pFlags?.left) continue;
    const top = d.top_message ? await m.appMessagesManager.getMessageByPeer(peerId, d.top_message).catch((): any => undefined) : undefined;
    out.push({peerId, title: chat.title || 'Kanal', lastDate: top?.date || 0, readMax: d.read_inbox_max_id || 0, muted: muted(d.notify_settings), archived: d.folder_id === 1});
  }
  return pickChannels(out, {maxAgeDays: MAX_AGE_DAYS});
}

const toRaw = (peerId: number, msg: any): RawPost | undefined => msg && ({
  peerId, mid: msg.mid, date: msg.date, message: msg.message, entities: msg.entities, grouped_id: msg.grouped_id,
  media: msg.media, views: msg.views, service: msg._ !== 'message'
});

async function lastPosts(peerId: number, limit: number): Promise<RawPost[]> {
  const m = mgr();
  try {
    const r = await m.appMessagesManager.getHistory({peerId, limit});
    const mids: number[] = (r?.history || []).slice(0, limit);
    const msgs = await Promise.all(mids.map((mid) => m.appMessagesManager.getMessageByPeer(peerId, mid).catch((): any => undefined)));
    return msgs.map((x) => toRaw(peerId, x)).filter(Boolean) as RawPost[];
  } catch{ return []; }
}

async function inParallel<T, R>(items: T[], n: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length); let i = 0;
  await Promise.all(Array.from({length: Math.min(n, items.length)}, async() => { while(i < items.length) { const k = i++; out[k] = await fn(items[k]); } }));
  return out;
}

// ---------------------------------------------------------------- ko'rinish yordamchilari
function avatar(peerId: number, size: number, mw: any, title: string): HTMLElement {
  try {
    const a = g().avatarNew?.({middleware: mw.get(), size, peerId});
    if(a?.node) { a.render?.(); return a.node as HTMLElement; }
  } catch{ /* avatar yo'q */ }
  return h('div', 'tz-fd-ph', (title.trim()[0] || '?').toUpperCase());
}

function richText(text: string, entities?: any[]): Node {
  try {
    const w = g().wrapRichText;
    if(w) return w(text, {entities});
  } catch{ /* oddiy matn */ }
  return document.createTextNode(text);
}

function openPost(peerId: number, mid?: number) {
  closeFeed();
  try { g().appImManager?.setInnerPeer?.(mid ? {peerId, lastMsgId: mid} : {peerId}); } catch{ /* ochilmadi */ }
}

// ---------------------------------------------------------------- lenta
let root: HTMLElement | null = null;
let onCloseCb: (() => void) | undefined;
let mwRoot: any = null;
let io: IntersectionObserver | null = null;

export const feedOpen = () => !!root?.isConnected;

export function closeFeed() {
  if(!root) return;
  root.remove(); root = null;
  io?.disconnect(); io = null;
  try { mwRoot?.destroy(); } catch{ /* bor-yo'q */ }
  mwRoot = null;
  const cb = onCloseCb; onCloseCb = undefined; cb?.();
}

function lazyMedia(box: HTMLElement, post: FeedPost) {
  const ms = mediaSize(post.media);
  if(!ms) return;
  const load = () => {
    const w = box.clientWidth || 360, s = fitBox(ms.w, ms.h, w);
    try {
      g().wrapPhoto?.({photo: ms.photo, message: post as any, container: box.querySelector('.tz-fd-mc') || box, boxWidth: s.w, boxHeight: s.h, fillBox: true, middleware: mwRoot?.get?.(), withoutPreloader: true, noFadeIn: true});
    } catch{ /* rasm yuklanmadi — kulrang quti qoladi */ }
  };
  if(io) { (box as any).tzLoad = load; io.observe(box); } else load();
}

function postCard(post: FeedPost, title: string, now: number): HTMLElement {
  const card = btn('tz-fd-card');
  card.dataset.peer = String(post.peerId); card.dataset.mid = String(post.mid);
  const who = h('div', 'tz-fd-who', h('div', 'tz-fd-name', title), h('div', 'tz-fd-time', postTime(post.date, now)));
  (who.firstChild as HTMLElement).dir = 'auto';
  const top = h('div', 'tz-fd-top', avatar(post.peerId, 38, mwRoot, title), who);
  if(post.unread) { const dot = h('span', 'tz-fd-dot'); dot.setAttribute('aria-label', 'Yangi'); top.append(dot); }
  card.append(top);

  const ms = mediaSize(post.media);
  if(ms) {
    const box = h('div', 'tz-fd-media');
    box.style.aspectRatio = `${ms.w} / ${Math.round(ms.w * Math.min(1.25, Math.max(0.5, ms.h / ms.w)))}`;
    box.append(h('div', 'tz-fd-mc'));
    const label = mediaLabel(post.media);
    if(post.album.length > 1) box.append(h('span', 'tz-fd-badge', `${post.album.length} ta`));
    else if(label === 'Video') box.append(h('span', 'tz-fd-badge', '▶ Video'));
    card.append(box);
    lazyMedia(box, post);
  }
  const text = post.message?.trim();
  if(text) {
    const t = h('div', 'tz-fd-text'); t.dir = 'auto';
    t.append(richText(post.message!, post.entities));
    card.append(t);
    if(text.length > 420 || text.split('\n').length > 8) {
      const more = btn('tz-fd-more', 'Ko\'proq');
      more.onclick = (e) => { e.stopPropagation(); t.classList.add('open'); more.remove(); };
      card.append(more);
    }
  } else if(!ms && post.media) {
    card.append(h('div', 'tz-fd-chip', mediaLabel(post.media)));
  }
  if(post.views) card.append(h('div', 'tz-fd-foot', icon('eye', 16), shortCount(post.views)));
  card.addEventListener('click', (e) => {
    if((e.target as HTMLElement).closest('a')) return;               // matndagi havola o'zi ochilsin
    openPost(post.peerId, post.mid);
  });
  return card;
}

const note = (title: string, text: string) => h('div', 'tz-fd-note', h('b', '', title), text);
const skeleton = () => { const f = document.createDocumentFragment(); for(let i = 0; i < 4; i++) f.append(h('div', 'tz-fd-skel')); return f; };

// «Obunalar»
async function showSubs(list: HTMLElement, alive: () => boolean, refresh: HTMLElement) {
  list.replaceChildren(skeleton());
  refresh.classList.add('tz-spin');
  let channels: ChannelInfo[] = [];
  try { channels = await loadChannels(); } catch{ /* ro'yxat olinmadi */ }
  if(!alive()) return;
  if(!channels.length) {
    refresh.classList.remove('tz-spin');
    list.replaceChildren(note('Hali yangilik yo\'q', 'Kanallarga obuna bo\'lsangiz, ularning yangi postlari shu yerda bitta lentada chiqadi. «Siz uchun» bo\'limida qiziqarli kanallarni toping.'));
    return;
  }
  const titles = new Map(channels.map((c) => [c.peerId, c.title]));
  const readMax: Record<number, number> = {};
  channels.forEach((c) => { readMax[c.peerId] = c.readMax || 0; });
  const since = Math.floor(Date.now() / 1000) - MAX_AGE_DAYS * 86400;
  let offset = 0, first = true;
  const shown = new Set<string>();
  const more = btn('tz-fd-load', 'Yana yuklash');

  const next = async() => {
    const part = channels.slice(offset, offset + BATCH);
    offset += part.length;
    more.disabled = true; more.textContent = 'Yuklanmoqda…';
    const lists = await inParallel(part, PARALLEL, (c) => lastPosts(c.peerId, PER_CHANNEL));
    if(!alive()) return;
    const posts = mergePosts(lists, readMax, since).filter((p) => !shown.has(p.key));
    const now = Math.floor(Date.now() / 1000);
    if(first) { list.replaceChildren(); first = false; }
    more.remove();
    posts.forEach((p) => { shown.add(p.key); list.append(postCard(p, titles.get(p.peerId) || 'Kanal', now)); });
    if(!shown.size && offset >= channels.length) list.append(note('Yangi post yo\'q', `Obuna kanallaringiz so'nggi ${MAX_AGE_DAYS} kunda post qo'ymagan.`));
    if(offset < channels.length) {
      more.disabled = false; more.textContent = `Yana yuklash (${channels.length - offset} ta kanal)`;
      list.append(more);
    }
    refresh.classList.remove('tz-spin');
  };
  more.onclick = () => { next(); };
  await next();
}

// «Siz uchun»
async function showRecs(list: HTMLElement, alive: () => boolean, refresh: HTMLElement) {
  list.replaceChildren(skeleton());
  refresh.classList.add('tz-spin');
  let chats: any[] = [];
  try {
    const r = await mgr().appChatsManager.getChannelRecommendations();
    chats = (r?.chats || []).filter((c: any) => c?._ === 'channel');
  } catch{ /* tavsiya yo'q */ }
  if(!alive()) return;
  refresh.classList.remove('tz-spin');
  chats = chats.filter((c, i, a) => a.findIndex((x) => x.id === c.id) === i);
  if(!chats.length) {
    list.replaceChildren(note('Tavsiyalar hozircha yo\'q', 'Telegram tavsiyalarni obuna kanallaringizga qarab tanlaydi. Bir nechta kanalga obuna bo\'lib, keyinroq qayta qarang.'));
    return;
  }
  list.replaceChildren(h('div', 'tz-fd-note', 'Obunalaringizga o\'xshash kanallar. Telegram tavsiya qiladi, Toza\'da bepul.'));
  (list.firstChild as HTMLElement).style.margin = '10px 20px 4px';
  const now = Math.floor(Date.now() / 1000);
  const cards = chats.map((c) => {
    const peerId = -Number(c.id);
    const card = btn('tz-fd-card');
    card.dataset.peer = String(peerId);
    const name = h('div', 'tz-fd-name', c.title || 'Kanal'); name.dir = 'auto';
    const info = h('div', 'tz-fd-time', c.participants_count ? `${shortCount(c.participants_count)} obunachi` : 'Kanal');
    const joined = !!c.pFlags && !c.pFlags.left;
    const join = btn('tz-fd-join' + (joined ? ' done' : ''), joined ? 'A\'zosiz' : 'Qo\'shilish');
    join.onclick = async(e) => {
      e.stopPropagation();
      if(join.classList.contains('done')) return;
      join.disabled = true;
      try { await mgr().appChatsManager.joinChannel(Number(c.id)); join.classList.add('done'); join.textContent = 'A\'zosiz'; g().toast?.('Kanalga qo\'shildingiz'); } catch{ join.textContent = 'Xato'; }
      join.disabled = false;
    };
    card.append(h('div', 'tz-fd-rec', avatar(peerId, 50, mwRoot, c.title || '?'), h('div', 'tz-fd-who', name, info), join));
    card.onclick = () => openPost(peerId);
    list.append(card);
    return {card, peerId};
  });
  // har tavsiyaning oxirgi posti (ochiq kanallar a'zo bo'lmasa ham o'qiladi)
  await inParallel(cards.slice(0, 15), PARALLEL, async({card, peerId}) => {
    const posts = await lastPosts(peerId, 3);
    if(!alive()) return;
    const p = mergePosts([posts])[0];
    if(!p) return;
    const txt = p.message?.trim() || mediaLabel(p.media);
    if(!txt) return;
    const prev = h('div', 'tz-fd-prev', `${postTime(p.date, now)} · ${txt}`); prev.dir = 'auto';
    card.append(prev);
  });
}

/** Lentani ochadi. `host` berilmasa — chap ustun (telefonda butun ekran), u ham bo'lmasa ekran ustida. */
export function openFeed(opts: {host?: HTMLElement | null, onClose?: () => void} = {}) {
  if(feedOpen()) return root!;
  ensureCss();
  const host = opts.host || document.querySelector<HTMLElement>('#column-left .item-main');
  onCloseCb = opts.onClose;
  mwRoot = getMiddleware();
  io = typeof IntersectionObserver === 'function' ? new IntersectionObserver((es) => es.forEach((e) => {
    if(!e.isIntersecting) return;
    io?.unobserve(e.target); (e.target as any).tzLoad?.(); (e.target as any).tzLoad = undefined;
  }), {rootMargin: '600px 0px'}) : null;

  const el = h('div', 'tz-fd' + (host ? '' : ' tz-fd-fixed'));
  el.setAttribute('role', 'region'); el.setAttribute('aria-label', 'Yangiliklar');
  root = el;
  const close = btn('tz-fd-ib', icon('back', 22)); close.setAttribute('aria-label', 'Orqaga');
  close.onclick = () => closeFeed();
  const refresh = btn('tz-fd-ib', icon('loop', 22)); refresh.setAttribute('aria-label', 'Yangilash');
  const title = h('h2', '', 'Yangiliklar');
  el.append(h('div', 'tz-fd-head', close, title, refresh));

  const seg = h('div', 'tz-fd-seg'); seg.setAttribute('role', 'tablist');
  const list = h('div', 'tz-fd-list');
  let tab: 'subs' | 'recs' = 'subs';
  try { if(localStorage.getItem(TAB_LS) === 'recs') tab = 'recs'; } catch{ /* xotira yopiq */ }
  let run = 0;
  const show = () => {
    const my = ++run;
    const alive = () => my === run && root === el;
    seg.querySelectorAll('button').forEach((b) => { const on = b.dataset.t === tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); });
    list.scrollTop = 0;
    (tab === 'subs' ? showSubs : showRecs)(list, alive, refresh).catch(() => { if(alive()) list.replaceChildren(note('Yuklab bo\'lmadi', 'Internetni tekshirib, «Yangilash»ni bosing.')); refresh.classList.remove('tz-spin'); });
  };
  for(const [t, label] of [['subs', 'Obunalar'], ['recs', 'Siz uchun']] as const) {
    const b = btn('', label); b.dataset.t = t; b.setAttribute('role', 'tab');
    b.onclick = () => { if(tab === t) { list.scrollTo({top: 0, behavior: 'smooth'}); return; } tab = t; try { localStorage.setItem(TAB_LS, t); } catch{ /* yopiq */ } show(); };
    seg.append(b);
  }
  refresh.onclick = () => show();
  el.append(seg, list);
  (host || document.body).append(el);
  show();
  return el;
}
