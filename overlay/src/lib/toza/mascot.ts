// Tozachi — Toza'ning jonli hamrohi (Toza Living Mascot System), ishga tushirish va tweb bilan bog'lash.
//  - View: bitta personaj (3D, `mascot-3d.ts`; WebGL bo'lmasa yoki foydalanuvchi o'z rasmini qo'ysa SVG) va uning holatlari, ko'z qisish, qarash, mikroharakatlar, holatlar orasida silliq o'tish.
//  - Companion: ekran bo'yicha joylashuv (chatlar, chat, profil, sozlamalar), ilova hodisalari (Event Manager orqali),
//    sherik bilan real vaqt sinxronizatsiyasi va hissiyotlar paneli.
// Sinxronizatsiya Telegram'ning o'z real vaqt kanali orqali: `messages.setTyping` + `sendMessageEmojiInteraction` (tweb uni
// MTProto WebSocket ulanishida yuboradi, sherikka `updateUserTyping` bo'lib keladi). Ichida faqat ruxsat etilgan hodisa nomi,
// tasodifiy nonce va (salomlashishda) ko'rinish kodi bor — xabar matni, chat nomi yoki boshqa ma'lumot yuborilmaydi.
import rootScope from '@lib/rootScope';
import {hotReloadGuard} from '@lib/solidjs/hotReloadGuardProvider';
import {
  ACHIEVEMENTS, EMPTY_STATS, HOLIDAY_LABEL, activeMood, achieved, applyLocks, dayKey, holidayFor, holidayLook, sanitizeStats, visitDay,
  DEFAULT_BEHAVIOR, DEFAULT_LOOK, EMOTIONS, EMOTION_ICON, EMOTION_LABEL, EVENT_STATE, EventManager, IdleDirector, Inbox, Outbox, SYNC_LABEL,
  VISIT_LINES, calmAllows, showsOn, decodeLook, decodePacket, encodeLook, FACE_BADGE, encodePacket, mergePrefs, motionLevel, nonce, reactTo, sanitizePrefs, stateDef, transitionFor
} from './mascot-core';
import type {Emotion, Look, MascotPrefs, Micro, Packet, Screen, StateName, Stats, SyncKind} from './mascot-core';
import {FACE_PARTS, luminance, mascotSvg} from './mascot-svg';
import {MASCOT_CSS} from './mascot-css';
import {Model, mount, ready3d, unmount} from './mascot-3d';
import type {Host, Input} from './mascot-3d';
import {getFlags} from './prefs';
import {isStrict} from './play';

const LS = 'toza_mascot', LS_HELLO = 'toza_mascot_hello';
export const PREFS_EVENT = 'tozachi-prefs';
const SIZE_PX: Record<Look['size'], number> = {s: 52, m: 62, l: 74};
const AMP = {low: 0.55, normal: 1, high: 1.4};
const MIMIC = {soft: 0.85, normal: 1, strong: 1.22};

// ---------------------------------------------------------------- sozlamalar
let prefsCache: MascotPrefs | null = null;
export function mascotPrefs(): MascotPrefs {
  if(prefsCache) return prefsCache;
  let raw: any = null;
  try { raw = JSON.parse(localStorage.getItem(LS) || 'null'); } catch{ /* buzilgan */ }
  // Yangi o'rnatishda (hali sozlama saqlanmagan) Tozachi o'chiq: foydalanuvchi o'zi Toza sozlamalari → Tozachi'dan yoqadi.
  // Avval saqlangan sozlamasi borlar tanlovi o'zgarmaydi.
  prefsCache = sanitizePrefs(raw || {look: DEFAULT_LOOK, behavior: {...DEFAULT_BEHAVIOR, on: false}});
  return prefsCache;
}
export function setMascotPrefs(p: {look?: Partial<Look>; behavior?: Partial<MascotPrefs['behavior']>; img?: string}, fromRemote = false): boolean {
  const cur = mascotPrefs();
  const next = sanitizePrefs({look: {...cur.look, ...p.look}, behavior: {...cur.behavior, ...p.behavior}, img: p.img ?? cur.img, u: fromRemote ? cur.u : Date.now()});
  try { localStorage.setItem(LS, JSON.stringify(next)); } catch{ if(p.img) return false; }   // rasm xotiraga sig'masa, saqlamaymiz
  prefsCache = next;
  window.dispatchEvent(new Event(PREFS_EVENT));
  if(!fromRemote && (p.look || p.img !== undefined)) saveToCloud().catch((): void => undefined);
  return true;
}

// ---------------------------------------------------------------- kayfiyat, yutuqlar, Premium, bayram
const LS_MOOD = 'toza_mascot_mood', LS_STATS = 'toza_mascot_stats', LS_ACH = 'toza_mascot_ach';
const readJson = (k: string) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch{ return null; } };
const writeJson = (k: string, v: any) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch{ /* yopiq */ } };
export const myMood = (): Emotion | null => activeMood(readJson(LS_MOOD), new Date());
export function setMood(e: Emotion | null) { writeJson(LS_MOOD, e ? {e, day: dayKey(new Date())} : null); window.dispatchEvent(new Event(PREFS_EVENT)); }
export const mascotStats = (): Stats => sanitizeStats(readJson(LS_STATS) || EMPTY_STATS);
/** Toza Premium («To'liq tarif»): Sharpa obunasi (biz.ts keshi). */
export const isPremium = () => { try { return localStorage.getItem('toza_biz_paid') === '1'; } catch{ return false; } };
/** Bayram libosisiz ko'rinish: tayyor Tozachilar va stikerlar uchun (stiker bayramdan keyin ham qoladi). */
export const everydayLook = (l: Look = mascotPrefs().look): Look => applyLocks(l, mascotStats(), isPremium());
/** Ekranda ko'rinadigan ko'rinish: qulflangan narsalar yechiladi, bayram kunlari maxsus libos. */
export function effectiveLook(l: Look = mascotPrefs().look, d = new Date()): Look {
  const base = everydayLook(l);
  return mascotPrefs().behavior.holidays ? holidayLook(base, holidayFor(d)) : base;
}
export const todayHoliday = () => { const h = holidayFor(new Date()); return h ? HOLIDAY_LABEL[h] : ''; };
/** Statistikani yangilab, yangi ochilgan yutuqlarni qaytaradi. */
export function bumpStats(fn: (s: Stats) => Stats): typeof ACHIEVEMENTS {
  const next = fn(mascotStats());
  writeJson(LS_STATS, next);
  const had = new Set<string>(readJson(LS_ACH) || []);
  const now = achieved(next);
  writeJson(LS_ACH, now);
  return ACHIEVEMENTS.filter((a) => now.includes(a.id) && !had.has(a.id));
}

// ---------------------------------------------------------------- bitta personaj
export class View {
  el: HTMLDivElement;
  look: Look;
  state: StateName | '' = '';
  mood: Emotion | null = null;
  img: string;
  /** 3D model (null — SVG chizilgan). */
  model: Model | null = null;
  private host: Host | null = null;
  private tempo = {speed: 1, amp: 1};
  private microT = 0;
  private lookBusy = 0;
  constructor(look: Look, img = '') {
    this.el = document.createElement('div');
    this.el.className = 'tzc';
    this.look = look;
    this.img = img;
    this.render();
    window.addEventListener('tozachi-3d-off', () => this.render(), {once: true});
  }
  render() {
    const l = this.look;
    if(!this.img && ready3d()) {
      if(!this.model) {
        this.model = new Model(this.input('idle'));
        this.host = {el: this.el, model: this.model, width: () => parseFloat(this.el.style.getPropertyValue('--tzc-w')) || this.el.clientWidth || 64};
        this.el.replaceChildren(this.model.cv);
        this.setTempo(this.tempo.speed, this.tempo.amp);
      }
      mount(this.host!);
    } else {
      if(this.host) unmount(this.host);
      this.model = this.host = null;
      this.el.innerHTML = mascotSvg(l, 'tzc', this.img);
    }
    this.el.classList.toggle('tzc-3d', !!this.model);
    this.el.classList.toggle('tzc-photo', !!this.img);
    const s = this.el.style;
    s.setProperty('--tzc-body', l.body);
    s.setProperty('--tzc-accent', l.accent);
    s.setProperty('--tzc-eye', l.eyeColor);
    s.setProperty('--tzc-line', luminance(l.body) < 0.12 ? '#E2E8F0' : '#0F2A4A');
    s.setProperty('--tzc-mimic', String(MIMIC[l.mimic]));
    const st = this.state || 'idle';
    this.state = '';
    this.set(st as StateName, true);
  }
  setLook(l: Look, img = this.img) { if(encodeLook(l) === encodeLook(this.look) && img === this.img) return; this.look = l; this.img = img; this.render(); }
  /** Holatga o'tish. Oldingi pozadan yangisiga silliq o'tadi (animatsiyalarni aralashtirish). */
  setMood(e: Emotion | null) { if(this.mood === e) return; this.mood = e; if(this.state === 'idle') this.set('idle', true); }
  /** Holat ta'rifi. Bo'sh turganda tanlangan kunlik kayfiyat yuzda ko'rinadi (harakatsiz, faqat ifoda). */
  private def(name: StateName) {
    return name === 'idle' && this.mood ? {...stateDef('emo_' + this.mood), prop: 'none' as const, motion: 'idle' as const, ms: 0} : stateDef(name);
  }
  private input(name: StateName): Input {
    const d = this.def(name), f = FACE_PARTS[d.face];
    return {look: this.look, motion: d.motion, prop: d.prop, eyes: f.eyes, mouth: f.mouth === 'base' ? this.look.mouth : f.mouth, brows: f.brows, cheeks: !!f.cheeks, lid: !!f.lid,
      micro: (this.el.dataset.micro as Micro) || '', sleep: name === 'sleep'};
  }
  set(name: StateName, force = false) {
    if(this.state === name && !force) return;
    const d = this.def(name), parts = FACE_PARTS[d.face];
    const ds = this.el.dataset;
    const motionChanged = ds.motion !== d.motion;
    if(this.model) this.model.set(this.input(name), !!d.ms && !force);
    else if(motionChanged && !force && !this.el.classList.contains('tzc-static')) this.blend();
    else if(!motionChanged && !force && d.ms) { ds.motion = 'idle'; void this.el.getBoundingClientRect(); }  // bir xil harakat qayta boshlanadi
    this.state = name;
    ds.state = name;
    ds.face = d.face;
    ds.eyes = parts.eyes;
    ds.mouth = parts.mouth === 'base' ? this.look.mouth : parts.mouth;
    ds.brows = parts.brows;
    ds.cheeks = parts.cheeks ? '1' : '0';
    ds.lid = parts.lid ? '1' : '0';
    ds.prop = d.prop;
    ds.motion = d.motion;
    if(this.img) {
      const b = this.el.querySelector('.tzc-badge'), e = FACE_BADGE[d.face];
      if(b) { if(e) b.querySelector('text')!.textContent = e; b.classList.toggle('on', !!e); }
    }
  }
  /** Joriy pozani «suratga olib», undan yangi holatga 200 ms ichida o'tamiz (WAAPI: yopiq oxirgi kadr = yangi holat). */
  private blend() {
    const parts = this.el.querySelectorAll<SVGGElement>('.tzc-root,.tzc-head,.tzc-arm-l,.tzc-arm-r');
    parts.forEach((p) => {
      const t = getComputedStyle(p).transform;
      if(!t || t === 'none' || !p.animate) return;
      try { p.animate([{transform: t}], {duration: 200, easing: 'cubic-bezier(.2,.8,.2,1)'}); } catch{ /* eski brauzer */ }
    });
  }
  lookAt(x: number, y: number, hold = 0) {
    if(this.lookBusy > Date.now() && !hold) return;
    const c = (v: number) => Math.max(-1, Math.min(1, v));
    this.el.style.setProperty('--tzc-lx', c(x).toFixed(2));
    this.el.style.setProperty('--tzc-ly', c(y).toFixed(2));
    if(this.model) { this.model.gx = c(x); this.model.gy = c(y); }
    if(hold) this.lookBusy = Date.now() + hold;
  }
  blink(double = false) {
    if(this.el.dataset.eyes !== 'open' && this.el.dataset.eyes !== 'big') return;
    if(this.model) { this.model.blink(double); return; }
    const once = (delay: number) => setTimeout(() => { this.el.classList.add('tzc-blink'); setTimeout(() => this.el.classList.remove('tzc-blink'), 120); }, delay);
    once(0);
    if(double) once(260);
  }
  micro(m: Micro) {
    clearTimeout(this.microT);
    if(m === 'blink' || m === 'double_blink') { this.blink(m === 'double_blink'); return; }
    const looks: Partial<Record<Micro, [number, number]>> = {look_left: [-1, 0.1], look_right: [1, 0.1], look_up: [0.2, -1], look_down: [0, 0.9], glance: [Math.random() > 0.5 ? 0.8 : -0.8, -0.4]};
    if(looks[m]) { const [x, y] = looks[m]!; this.lookAt(x, y, 1400); this.microT = window.setTimeout(() => this.lookAt(0, 0, 1), 1500); return; }
    const apply = () => this.model?.set(this.input(this.state as StateName));
    this.el.dataset.micro = m;
    apply();
    this.microT = window.setTimeout(() => { delete this.el.dataset.micro; apply(); }, m === 'stretch' || m === 'yawn' ? 1300 : 900);
  }
  /** Ovozli xabar yozilayotganda og'iz ochilishi (0..1). */
  setVol(v: number) {
    if(v > 0) this.el.style.setProperty('--tzc-vol', v.toFixed(2)); else this.el.style.removeProperty('--tzc-vol');
    if(this.model) this.model.vol = v;
  }
  setTempo(speed: number, amp: number) {
    this.tempo = {speed, amp};
    if(this.model) { this.model.speed = speed; this.model.amp = amp; }
    this.el.style.setProperty('--tzc-k', String(speed));
    this.el.style.setProperty('--tzc-amp', String(amp));
  }
}

// ---------------------------------------------------------------- hamroh (ekranda yuradigan Tozachi)
type PeerInfo = {look: Look | null; seen: number; helloAt: number; answeredAt: number; mood?: Emotion; counted?: boolean; name?: string};
const h = (tag: string, cls = '', ...kids: (Node | string)[]) => { const e = document.createElement(tag); if(cls) e.className = cls; kids.forEach((k) => e.append(k)); return e; };
const now = () => Date.now();

class Companion {
  em = new EventManager();
  director = new IdleDirector();
  inbox = new Inbox();
  outbox = new Outbox();
  peers = new Map<string, PeerInfo>();
  stage!: HTMLDivElement;
  mine!: View;
  mineActor!: HTMLDivElement;
  peer: View | null = null;
  peerActor: HTMLDivElement | null = null;
  link!: HTMLDivElement;
  screen: Screen = 'hidden';
  chatPeer = '';
  myLastJoyAt = -Infinity;
  lastInput = now();
  waitingPeer = '';
  offline = false;
  private pumpT = 0;
  private placeT = 0;
  private tickT = 0;
  private idleT = 0;
  private blinkT = 0;
  private pos = {x: -1, y: -1};
  private peerShownAt = 0;
  /** Erkin sayr: joriy chiziq bo'ylab nisbiy o'rin (0..1), null — odatiy joy. */
  private roamX: number | null = null;
  private roamT = 0;
  private walking = false;
  private away = false;
  guest: {view: View; actor: HTMLDivElement} | null = null;

  start() {
    const st = document.createElement('style');
    st.id = 'tzc-style';
    st.textContent = MASCOT_CSS + RESERVE_CSS;
    document.head.append(st);
    this.stage = h('div', 'tzc-stage') as HTMLDivElement;
    this.link = h('div', 'tzc-link') as HTMLDivElement;
    this.mine = new View(effectiveLook(), mascotPrefs().img);
    this.mine.setMood(myMood());
    this.mineActor = this.actor(this.mine, `${mascotPrefs().behavior.name}: hissiyot va harakatlar`);
    this.mineActor.classList.add('tzc-gone');
    this.stage.append(this.link, this.mineActor);
    document.body.append(this.stage);
    this.applyPrefs();
    window.addEventListener(PREFS_EVENT, () => this.applyPrefs());
    this.bindActor();
    this.bindApp();
    this.reward(bumpStats((st) => visitDay(st, new Date())));
    this.dailyHello();
    setInterval(() => { this.mine.setLook(effectiveLook(), mascotPrefs().img); this.mine.setMood(myMood()); this.paintMood(); }, 10 * 60_000);   // kun almashsa
    this.loop();
    this.scheduleIdle();
    this.scheduleBlink();
    this.scheduleRoam();
    this.place();
  }

  /** Salomlashish va bayram tabrigi: har ochilishda emas, kuniga bir marta (faqat ekranda ko'rinib turganda). */
  private greeted = '';
  private dailyHello() {
    const day = dayKey(new Date());
    if(this.greeted === day || this.screen === 'hidden' || !this.shown) return;
    this.greeted = day;
    try { if(localStorage.getItem(LS_HELLO) === day) return; localStorage.setItem(LS_HELLO, day); } catch{ /* yopiq */ }
    setTimeout(() => this.em.play('greet', now()), 500);
    const hol = todayHoliday();
    if(hol && mascotPrefs().behavior.holidays) setTimeout(() => { if(!this.sayEl?.classList.contains('on')) this.say(`${hol} muborak! 🎉`, 4500); }, 2600);   // muhimroq gapni bosib ketmaydi
  }

  private actor(v: View, label: string) {
    const a = h('div', 'tzc-actor', v.el) as HTMLDivElement;
    a.tabIndex = 0;
    a.setAttribute('role', 'button');
    a.setAttribute('aria-label', label);
    return a;
  }

  applyPrefs() {
    const p = mascotPrefs(), b = p.behavior;
    this.mine.setLook(effectiveLook(p.look), p.img);
    this.mine.setMood(myMood());
    this.paintMood();
    this.em.speed = b.speed;
    this.mineActor.setAttribute('aria-label', `${b.name}: hissiyot va harakatlar`);
    const lvl = this.level();
    for(const a of [this.mineActor, this.peerActor]) {
      if(!a) continue;
      a.classList.toggle('tzc-static', lvl === 'static');
      a.classList.toggle('tzc-lite', lvl === 'lite');
      a.style.setProperty('--tzc-k', String(b.speed));
    }
    for(const v of [this.mine, this.peer]) v?.setTempo(b.speed, AMP[b.intensity]);
    for(const v of [this.mine, this.peer]) v?.el.classList.toggle('tzc-static', lvl === 'static');
    this.place(true);
  }
  private moodBadge: HTMLElement | null = null;
  paintMood() {
    const m = myMood();
    if(!m) { this.moodBadge?.remove(); this.moodBadge = null; return; }
    if(!this.moodBadge) { this.moodBadge = h('span', 'tzc-mood'); this.mineActor.append(this.moodBadge); }
    this.moodBadge.textContent = EMOTION_ICON[m];
  }
  private sayEl: HTMLElement | null = null;
  private sayT = 0;
  private later: {text: string; ms: number; at: number} | null = null;
  /** Tozachi gapiradi: kichik pufakcha (masalan, «12 ta kontakt tozalandi»). */
  say(text: string, ms = 3800, actor = this.mineActor) {
    if(actor === this.mineActor && !this.shown) { this.later = {text, ms, at: now()}; return; }   // hozir ko'rinmayapti: chiqqanida aytadi
    if(!this.sayEl) this.sayEl = h('div', 'tzc-say');
    this.sayEl.textContent = text;
    this.sayEl.setAttribute('role', 'status');
    actor.append(this.sayEl);
    actor.classList.toggle('tzc-right', this.pos.x > innerWidth / 2);
    this.fitSay();
    requestAnimationFrame(() => this.sayEl?.classList.add('on'));
    clearTimeout(this.sayT);
    this.sayT = window.setTimeout(() => this.sayEl?.classList.remove('on'), ms);
  }
  /** Pufakcha ekran chetidan chiqib, matni kesilib qolmasin. */
  private fitSay() {
    const say = this.sayEl, actor = say?.parentElement;
    if(!say || !actor) return;
    const w = say.offsetWidth;
    // Tozachi yurib borayotgan bo'lishi mumkin: hozirgi emas, boradigan joyi olinadi
    const x = new DOMMatrix(actor.style.transform).m41 + actor.offsetWidth / 2 - w * (actor.classList.contains('tzc-right') ? 0.7 : 0.3);
    say.style.marginLeft = Math.round(Math.max(8, Math.min(innerWidth - w - 8, x)) - x) + 'px';
  }
  front = false;
  /** Yutuqlar: yangi ochilganini e'lon qiladi. */
  reward(list: typeof ACHIEVEMENTS) {
    if(!list.length) return;
    const a = list[0];
    const what: Record<string, string> = {hat: 'bosh kiyim', extra: 'bezak', neck: 'bo\'yin bezagi', outfit: 'kiyim', accent: 'rang'};
    setTimeout(() => { this.emit('achievement'); this.say(`${a.icon} Yutuq: ${a.title}! Yangi ${what[a.unlock.kind]} ochildi.`, 5200); this.applyPrefs(); }, 600);
  }
  level() {
    let weak = false;
    try { weak = document.documentElement.classList.contains('tz-m-lite'); } catch{ /* yo'q */ }
    const reduced = matchMedia?.('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('tz-m-off') || document.documentElement.classList.contains('tz-saver');   // batareya tejash: Tozachi qimirlamaydi
    return motionLevel({reduced, pref: mascotPrefs().behavior.motion, weak});
  }
  visible() {
    const b = mascotPrefs().behavior;
    return b.on && !(b.hiddenUntil > now());
  }

  // ------------------------------------------------ holatlar sikli
  private loop() {
    clearTimeout(this.tickT);
    if(!document.hidden) {
      const t = now();
      const s = this.em.tick(t);
      if(this.shown) this.mine.set(s);
      if(this.peer && this.peerQueue.length && this.peerQueue[0].until <= t) this.peerQueue.shift();
      if(this.peer) this.peer.set(this.peerQueue[0]?.state || 'idle');
    }
    this.tickT = window.setTimeout(() => this.loop(), 120);
  }
  peerQueue: {state: StateName; until: number}[] = [];
  playPeer(state: StateName) {
    const d = stateDef(state);
    this.peerQueue = [{state, until: now() + (d.ms || 4000) / this.em.speed}];
  }
  emit(type: string, key = '') {
    // ko'rinmay turganda hodisalar yig'ilib qolmaydi; tinch rejimda faqat muhimlariga javob beradi
    if(!this.shown || (mascotPrefs().behavior.where === 'calm' && !calmAllows(type) && !this.front)) return false;
    const s = EVENT_STATE[type] || (type as StateName);
    return this.em.play(s, now(), key);
  }
  private scheduleIdle() {
    clearTimeout(this.idleT);
    const {micro, wait} = this.director.next(mascotPrefs().look.character);
    this.idleT = window.setTimeout(() => {
      if(!document.hidden && this.mine.state === 'idle' && this.level() !== 'static') this.mine.micro(micro);
      if(this.peer && this.peer.state === 'idle' && Math.random() < 0.5) this.peer.micro(this.director.next('calm').micro);
      this.scheduleIdle();
    }, wait / mascotPrefs().behavior.speed);
  }
  private scheduleBlink() {
    clearTimeout(this.blinkT);
    const {double, wait} = this.director.blink();
    this.blinkT = window.setTimeout(() => {
      if(!document.hidden) { this.mine.blink(double); if(this.peer) setTimeout(() => this.peer?.blink(), 300 + Math.random() * 900); }
      this.scheduleBlink();
    }, wait);
  }

  // ------------------------------------------------ erkin sayr: bo'sh turganda o'z joyi bo'ylab yurib turadi
  private scheduleRoam() {
    clearTimeout(this.roamT);
    this.roamT = window.setTimeout(() => {
      const b = mascotPrefs().behavior;
      const free = b.roam && !document.hidden && this.level() === 'full' && this.mine.state === 'idle' && !this.peerActor && !this.guest && !this.away &&
        (this.screen === 'chatlist' || this.screen === 'chat') && !document.querySelector('.tzc-sheet-back') && now() - this.lastInput < 90_000;
      if(free) {
        const cur = this.roamX ?? (b.side === 'left' ? 0 : 1);
        let next = Math.random();
        if(Math.abs(next - cur) < 0.25) next = cur > 0.5 ? next * 0.4 : 0.6 + next * 0.4;
        this.walkTo(next);
      }
      this.scheduleRoam();
    }, (16_000 + Math.random() * 18_000) / mascotPrefs().behavior.speed);
  }
  /** Bir joydan ikkinchisiga yurib boradi (sakramasdan, qadam tashlab). */
  walkTo(frac: number | null, done?: () => void) {
    const from = this.pos.x;
    this.roamX = frac;
    this.walking = true;
    this.em.on('walk', now(), 8000);
    this.place(true);
    const dist = Math.abs(this.pos.x - from);
    const ms = Math.max(700, Math.min(4000, dist / 70 * 1000)) / mascotPrefs().behavior.speed;
    this.mineActor.classList.toggle('tzc-flip', this.pos.x < from);
    this.mineActor.style.transition = `transform ${ms}ms cubic-bezier(.45,0,.55,1),opacity .25s`;
    setTimeout(() => {
      this.walking = false;
      this.em.off('walk');
      this.mineActor.style.transition = '';
      this.place(true);
      done?.();
    }, ms);
  }

  // ------------------------------------------------ joylashuv va ekranlar orasida o'tish
  detectScreen(): Screen {
    if(!this.visible()) return 'hidden';
    const q = (s: string) => document.querySelector(s);
    if(q('.media-viewer-whole, .popup-call, .popup.active')) return 'hidden';
    // «Yangiliklar» va «Profil» sahifalari chatlar ro'yxati ustida ochiladi: ilgari Tozachi ularning ustida ham turardi
    if(q('.tz-fd, .tz-mp')) return this.front ? 'overlay' : 'hidden';
    if(q('.tz-back')) return this.front ? 'overlay' : 'hidden';           // Toza oynalari: faqat tozalash yordamchisi paytida
    const chats = q('#page-chats') as HTMLElement | null;           // kirish sahifalarida (login) ko'rinmaydi
    if(!chats || chats.style.display === 'none' || !q('#column-left')) return 'hidden';
    const body = document.body.classList;
    const narrow = innerWidth <= 600;
    if(body.contains('is-right-column-shown')) return 'profile';
    const chatOpen = !!q('#column-center .chat.active .chat-input') && (!narrow || !body.contains('is-left-column-shown'));
    if(chatOpen && narrow) return 'chat';
    if(q('#column-left .settings-container.active')) return 'settings';
    if(q('#column-left .is-search-active')) return 'search';
    if(chatOpen && !narrow && mascotPrefs().behavior.where === 'always') return 'chat';
    if(q('#column-left .sidebar-slider-item.active:not(.item-main):not(.settings-container)')) return 'settings';   // arxiv, kontaktlar, yangi guruh…
    if(chatOpen && !narrow && this.withPeer()) return 'chat';
    return 'chatlist';
  }
  /** Ochiq chatda sherikning Tozachisi ham bor yoki mehmon kelgan/ketgan. */
  private withPeer() { return !!(this.peerActor || this.guest || this.away || this.em.has('visit', now())); }
  /** Klaviatura ochiq: joy tor, Tozachi yozishga xalaqit bermaydi. */
  private keyboard() {
    const vv = (window as any).visualViewport;
    return !!vv?.height && innerWidth <= 600 && innerHeight - vv.height > 140;
  }
  /** Ekranda ko'rinib turibdimi. */
  shown = false;
  private wantAt = 0;
  place(force = false) {
    clearTimeout(this.placeT);
    this.placeT = window.setTimeout(() => this.place(), document.hidden ? 2000 : 450);
    const next = this.detectScreen();
    const prev = this.screen;
    if(next !== prev) {
      this.screen = next;
      this.roamX = null;
      const tr = transitionFor(prev, next);
      if(tr && this.shown && mascotPrefs().behavior.where === 'always') this.em.play(tr.state, now());
      if(next !== 'chat' && next !== 'hidden' && !(next === 'profile' && prev === 'chat')) this.showPeer(false);
    }
    const calm = mascotPrefs().behavior.where === 'calm';
    const want = showsOn(mascotPrefs().behavior.where, next, this.withPeer()) && !(calm && this.keyboard());
    if(!want) {
      this.wantAt = 0;
      this.setShown(false);
      this.peerActor?.classList.add('tzc-gone');
      this.link.classList.remove('on');
      return;
    }
    // ekran almashayotganda bir zum chiqib yo'qolmasin: joyi 0,35 s o'zgarmay tursagina chiqadi
    if(!this.shown) {
      if(!this.wantAt) this.wantAt = now();
      if(!this.front && !this.withPeer() && now() - this.wantAt < 350) { clearTimeout(this.placeT); this.placeT = window.setTimeout(() => this.place(), 380); return; }
    }
    const fresh = !this.shown;
    const w = SIZE_PX[mascotPrefs().look.size] * (next === 'chat' ? 0.82 : 1);
    this.mine.el.style.setProperty('--tzc-w', w + 'px');
    const hgt = w * 1.1;
    const side = mascotPrefs().behavior.side;
    const vv = (window as any).visualViewport;
    const vh = vv?.height ? Math.min(innerHeight, vv.height + (vv.offsetTop || 0)) : innerHeight;
    const rect = (s: string) => (document.querySelector(s) as HTMLElement | null)?.getBoundingClientRect();
    let x = 12, y = vh - hgt - 16;
    const left = rect('#column-left');
    this.stage.classList.toggle('tzc-front', next === 'overlay');
    if(next === 'overlay') {
      x = side === 'left' ? 12 : innerWidth - w - 12;
      y = vh - hgt - 18;
    } else if(next === 'chat') {
      const ci = rect('#column-center .chat.active .chat-input .chat-input-container') || rect('#column-center .chat.active .chat-input');
      if(ci && ci.width) {
        x = side === 'left' ? ci.left + 6 : ci.right - w - 64;
        if(this.roamX !== null) x = ci.left + 6 + this.roamX * Math.max(0, ci.width - w - 70);
        y = ci.top - hgt + 8;
      }
    } else if(next === 'profile') {
      const r = rect('#column-right');
      if(r && r.width) { x = r.right - w - 14; y = r.top + 64; }
    } else {
      const bar = rect('.tz-tabbar');
      const colL = left && left.width ? left : {left: 0, right: innerWidth, bottom: vh} as DOMRect;
      const bottom = bar && bar.height && bar.top > vh / 2 ? bar.top : Math.min(colL.bottom, vh);
      x = side === 'left' ? colL.left + 12 : colL.right - w - 84;
      if(this.roamX !== null) x = colL.left + 12 + this.roamX * Math.max(0, colL.right - colL.left - w - 96);
      y = bottom - hgt - 10;
      if(next === 'settings') x = colL.right - w - 16;
    }
    x = Math.round(Math.max(4, Math.min(innerWidth - w - 4, x)));
    y = Math.round(Math.max(56, Math.min(vh - hgt - 2, y)));
    this.band = {y, w, hgt};
    if(this.away) return;   // mehmonga ketgan: ekrandan tashqarida
    if(fresh) {             // yashirin turganda darrov yangi joyiga qo'yiladi: ekran bo'ylab uchib kelmaydi
      this.mineActor.style.transition = 'none';
      force = true;
    }
    if(!this.walking) this.mineActor.classList.toggle('tzc-flip', x + w / 2 > innerWidth / 2);
    if(force || Math.abs(x - this.pos.x) > 1 || Math.abs(y - this.pos.y) > 1) {
      this.pos = {x, y};
      this.mineActor.style.transform = `translate(${x}px,${y}px)`;
      this.fitSay();
    }
    if(fresh) { void this.mineActor.getBoundingClientRect(); this.mineActor.style.transition = ''; this.setShown(true); }
    const root = document.documentElement.classList;
    root.toggle('tzc-chat', next === 'chat');
    root.toggle('tzc-list', next === 'chatlist' || next === 'search');
    if(this.peerActor && (next === 'chat' || next === 'profile')) {
      this.peerActor.classList.remove('tzc-gone');
      const pw = w * 0.92;
      this.peer!.el.style.setProperty('--tzc-w', pw + 'px');
      const px = side === 'left' ? x + w + 10 : x - pw - 10;
      this.peerActor.style.transform = `translate(${Math.round(px)}px,${Math.round(y + (hgt - pw * 1.1))}px)`;
      this.peerActor.classList.toggle('tzc-flip', px > x);
      this.link.style.transform = `translate(${Math.min(x, px) + w * 0.5}px,${y + hgt * 0.55}px)`;
      this.link.style.width = Math.abs(px - x) + 'px';
      this.link.classList.toggle('on', now() - this.peerShownAt < 6000);
    }
  }

  private setShown(on: boolean) {
    if(this.shown === on) return;
    this.shown = on;
    this.mineActor.classList.toggle('tzc-gone', !on);
    if(!on) {
      document.documentElement.classList.remove('tzc-chat', 'tzc-list');
      this.em.clear();                                                          // yashiringan paytdagi harakat keyin o'ynab yubormaydi
      this.sayEl?.classList.remove('on');
      this.roamX = null;
      return;
    }
    this.mine.set('idle', true);
    this.dailyHello();
    const l = this.later;
    this.later = null;
    if(l && now() - l.at < 60 * 60_000) setTimeout(() => this.say(l.text, l.ms), 900);
  }

  band = {y: 0, w: 0, hgt: 0};

  // ------------------------------------------------ mehmonga borish: Tozachi ekrandan chiqib, suhbatdosh telefoniga «o'tadi»
  visit(t: number) {
    const peerId = this.chatPeer;
    if(!this.canSend(peerId) || this.away) return;
    const [icon, text] = VISIT_LINES[t];
    const name = mascotPrefs().behavior.name;
    this.say(`${icon} «${text}» — yetkazib kelaman!`, 1500);
    this.em.on('visit', now(), 12_000);
    setTimeout(() => {
      this.away = true;
      this.sayEl?.classList.remove('on');
      this.mineActor.classList.remove('tzc-flip');
      this.mineActor.style.transition = `transform ${1100 / mascotPrefs().behavior.speed}ms cubic-bezier(.45,0,.55,1),opacity .25s`;
      this.mineActor.style.transform = `translate(${innerWidth + 24}px,${this.pos.y}px)`;
      this.send(peerId, {k: 'visit', n: nonce(), t, nm: name, l: encodeLook(effectiveLook())});
    }, 1300);
    // qaytib keladi: boshqa tomondan kirib, joyiga yuradi
    setTimeout(() => {
      this.mineActor.style.transition = 'none';
      this.mineActor.style.transform = `translate(${-this.band.w - 24}px,${this.pos.y}px)`;
      void this.mineActor.getBoundingClientRect();
      this.away = false;
      this.em.off('visit');
      const back = this.roamX;
      this.pos.x = -this.band.w - 24;
      this.walkTo(back, () => { this.em.play('joy', now()); this.say('Yetkazdim! ✅', 2200); });
    }, 6800);
  }
  /** Suhbatdoshning Tozachisi mehmonga keldi: chetdan kirib, gapni aytadi va qaytib ketadi. */
  receiveVisit(peerId: string, p: Packet, look: Look | null) {
    if(!this.visible() || ['hidden', 'settings', 'profile'].includes(this.detectScreen()) || this.guest) return;
    const view = new View(look || DEFAULT_LOOK);
    const actor = this.actor(view, 'Mehmon Tozachi');
    actor.classList.add('tzc-peer', 'tzc-guest');
    const tag = h('span', 'tzc-tag', p.nm || 'Tozachi');
    actor.append(tag);
    Promise.resolve((rootScope as any).managers?.appUsersManager?.getUser?.(Number(peerId)))
      .then((u: any) => { const f = u?.first_name; if(f && typeof f === 'string') tag.textContent = `${p.nm || 'Tozachi'} · ${f.slice(0, 16)}`; }).catch((): void => undefined);
    const b = mascotPrefs().behavior;
    view.setTempo(b.speed, AMP[b.intensity]);
    const lvl = this.level();
    view.el.classList.toggle('tzc-static', lvl === 'static');
    this.guest = {view, actor};
    this.place(true);                                                          // tinch rejimda chatda yashirin edi: mehmonni kutib olishga chiqadi
    const w = this.band.w || 64, y = this.band.y || innerHeight - 140;
    view.el.style.setProperty('--tzc-w', w * 0.92 + 'px');
    actor.style.transition = 'none';
    actor.style.transform = `translate(${innerWidth + 20}px,${y}px)`;
    this.stage.append(actor);
    view.set('walk', true);
    actor.classList.add('tzc-flip');
    const stop = this.pos.x > innerWidth / 2 ? Math.max(8, this.pos.x - w - 18) : Math.min(innerWidth - w - 8, this.pos.x + w + 18);
    const walkMs = (lvl === 'static' ? 10 : 1300) / b.speed;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      actor.style.transition = `transform ${walkMs}ms cubic-bezier(.45,0,.55,1),opacity .25s`;
      actor.style.transform = `translate(${stop}px,${y}px)`;
    }));
    const [icon, text] = VISIT_LINES[p.t ?? 0];
    setTimeout(() => {
      view.set('hello');
      this.say(`${icon} ${text}`, 3600, actor);
      setTimeout(() => this.em.play('joy', now(), 'guest'), 500);
    }, walkMs + 100);
    setTimeout(() => {
      view.set('walk');
      actor.classList.remove('tzc-flip');
      actor.style.transform = `translate(${innerWidth + 20}px,${y}px)`;
      setTimeout(() => { actor.remove(); if(this.guest?.actor === actor) this.guest = null; }, walkMs + 50);
    }, walkMs + 4200);
  }

  // ------------------------------------------------ sherikning Tozachisi
  showPeer(on: boolean, look?: Look | null, name = '') {
    if(!on) {
      if(this.peerActor) { const a = this.peerActor; a.classList.add('tzc-gone'); setTimeout(() => a.remove(), 300); }
      this.peerActor = null; this.peer = null; this.link.classList.remove('on');
      return;
    }
    if(!this.peer) {
      this.peer = new View(look || DEFAULT_LOOK);
      this.peerActor = this.actor(this.peer, 'Suhbatdosh Tozachisi');
      this.peerActor.classList.add('tzc-peer', 'tzc-flip', 'tzc-gone');
      const forPeer = this.chatPeer;
      const tname = this.peers.get(forPeer)?.name || '';
      const tag = h('span', 'tzc-tag', tname || name || 'Suhbatdosh');
      this.peerActor.append(tag);
      Promise.resolve((rootScope as any).managers?.appUsersManager?.getUser?.(Number(forPeer)))
        .then((u: any) => { const t = u?.first_name; if(t && typeof t === 'string' && this.chatPeer === forPeer) tag.textContent = (tname ? `${tname} · ` : '') + t.slice(0, 16); }).catch((): void => undefined);
      this.peerActor.addEventListener('click', () => this.openSheet());
      this.stage.append(this.peerActor);
      this.applyPrefs();
      this.peerShownAt = now();
      requestAnimationFrame(() => { this.place(true); requestAnimationFrame(() => this.peerActor?.classList.remove('tzc-gone')); });
    } else if(look) this.peer.setLook(look);
  }

  // ------------------------------------------------ ilova hodisalari (Action Awareness)
  private bindApp() {
    // chat ochildi / yopildi
    const onPeer = (peerId: any) => {
      const id = peerId ? String(peerId) : '';
      if(id === this.chatPeer) return;
      this.chatPeer = id;
      this.showPeer(false);
      if(!id) return;
      this.emit('chat_open', id);
      if(this.waitingPeer && this.waitingPeer !== id) { this.em.off('waiting_reply'); this.waitingPeer = ''; }
      const info = this.peers.get(id);
      if(info?.look && now() - info.seen < 10 * 60_000) this.showPeer(true, info.look, '');
      this.sayHello(id);
    };
    const hookIm = async() => {
      for(let i = 0; i < 40; i++) {
        const im = hotReloadGuard.appImManager as any;
        if(im?.addEventListener) {
          im.addEventListener('peer_changed', (chat: any) => onPeer(chat?.peerId));
          if(im.chat?.peerId) onPeer(im.chat.peerId);
          return;
        }
        await new Promise((r) => setTimeout(r, 1500));
      }
    };
    hookIm();
    (this as any).onPeer = onPeer;           // sinov sahifasi uchun

    // yozish: chat maydoni va qidiruv
    document.addEventListener('input', (e) => {
      const t = e.target as HTMLElement;
      if(!t?.closest) return;
      this.activity();
      const composer = t.closest('.input-message-input') as HTMLElement | null;
      if(composer) {
        const len = (composer.textContent || '').length;
        if(!len) { this.em.off('typing'); this.em.off('long_typing'); return; }
        this.em.on(len > 140 ? 'long_typing' : 'typing', now(), 2600);
        if(len > 140) this.em.off('typing');
        this.mine.lookAt(mascotPrefs().behavior.side === 'left' ? 0.8 : -0.8, 0.8, 900);
        return;
      }
      if(t.closest('.input-search')) { this.em.on('search', now(), 4000); this.mine.lookAt(Math.random() * 2 - 1, 0.6, 700); }
    }, true);
    document.addEventListener('focusin', (e) => { if((e.target as HTMLElement)?.closest?.('.input-search')) this.em.on('search', now(), 6000); }, true);
    document.addEventListener('focusout', (e) => { if((e.target as HTMLElement)?.closest?.('.input-search')) this.em.off('search'); }, true);

    // xabarlar
    rootScope.addEventListener('history_append', ({message}: any) => {
      if(!message) return;
      const pid = String(message.peerId ?? '');
      if(message.pFlags?.out) {
        if(pid !== this.chatPeer) return;
        this.em.off('typing'); this.em.off('long_typing');
        this.emit('message_sent');
        this.reward(bumpStats((st) => ({...st, sent: st.sent + 1})));
        if(Number(pid) > 0 && mascotPrefs().behavior.where === 'always') { this.waitingPeer = pid; this.em.on('waiting_reply', now(), 90_000); }
        return;
      }
      if(pid && pid === this.chatPeer) {
        if(this.waitingPeer === pid) { this.em.off('waiting_reply'); this.waitingPeer = ''; }
        this.emit('message_received');
        this.mine.lookAt(0, -1, 1200);
      } else if(Number(pid) > 0) this.emit('message_elsewhere');
    });
    rootScope.addEventListener('history_delete', ({peerId}: any) => { if(String(peerId) === this.chatPeer) this.emit('message_deleted'); });
    rootScope.addEventListener('message_edit', ({peerId, message}: any) => {
      if(String(peerId) !== this.chatPeer || !message?.pFlags?.out || !message.edit_date) return;
      if(Math.abs(Date.now() / 1000 - message.edit_date) < 15) this.emit('message_edited', String(message.mid));
    });
    rootScope.addEventListener('message_error' as any, () => this.emit('error'));

    // internet
    // qisqa uzilishlar (tunnel, Wi-Fi almashishi) uchun vahima qilmaydi: 4 s dan uzoq davom etsagina ko'rsatadi
    let netT = 0;
    const net = (down: boolean) => {
      if(down === this.offline) return;
      this.offline = down;
      clearTimeout(netT);
      if(down) netT = window.setTimeout(() => this.em.on('offline', now()), 4000);
      else { if(this.em.has('offline', now())) { this.em.off('offline'); this.emit('success'); } if(this.chatPeer) this.sayHello(this.chatPeer, true); this.pump(); }
    };
    window.addEventListener('offline', () => net(true));
    window.addEventListener('online', () => net(false));
    rootScope.addEventListener('connection_status_change' as any, (s: any) => {
      if(!s || s.isFileNetworker || s.isFileUpload || s.isFileDownload) return;
      if(s.status === 0 && navigator.onLine !== false) net(false);
    });
    if(navigator.onLine === false) net(true);

    // zaxira (hooks.ts) va boshqa Toza qismlari
    // zaxira har 15 soniyada yoziladi: qisqa yuklashlarda Tozachi bezovta qilmaydi, faqat 0,7 s dan uzoq davom etsa ko'rsatadi
    let bkT = 0, bkShown = false, bkErrAt = 0;
    window.addEventListener('toza-backup', (e: any) => {
      const ph = e?.detail?.phase;
      if(ph === 'start') { if(mascotPrefs().behavior.where === 'calm') return; clearTimeout(bkT); bkT = window.setTimeout(() => { bkShown = true; this.em.on('backup_started', now(), 60_000); }, 700); return; }
      clearTimeout(bkT);
      this.em.off('backup_started');
      if(ph === 'done' && bkShown) this.emit('success');
      if(ph === 'error' && mascotPrefs().behavior.where === 'always' && now() - bkErrAt > 10 * 60_000) { bkErrAt = now(); this.emit('error'); }
      bkShown = false;
    });
    window.addEventListener('tozachi', (e: any) => {
      const d = e?.detail || {}, t = d.type;
      if(t === 'cleanup') {                        // kontakt/kanal tozalash (cleaner.ts)
        if(d.phase === 'start') { this.front = true; this.em.on('cleanup', now(), 120_000); this.place(true); this.say('Tozalayapman… 🧹', 2500); return; }
        this.em.off('cleanup');
        if(d.phase === 'done') {
          const n = Math.max(0, Number(d.n) || 0);
          this.emit('success');
          this.say(String(d.text || `${n} ta tozalandi!`) + ' ✨', 4200);
          this.reward(bumpStats((st) => ({...st, cleaned: st.cleaned + n})));
        } else this.emit('error');
        setTimeout(() => { this.front = false; this.place(true); }, 4600);
        return;
      }
      if(typeof t === 'string' && EVENT_STATE[t]) this.emit(t);
    });
    // ovozli xabar yozilmoqda: og'iz ovoz balandligiga qarab ochiladi (dict.ts → toza-rec)
    let recRaf = 0;
    window.addEventListener('toza-rec', (e: any) => {
      cancelAnimationFrame(recRaf);
      const src = e?.detail?.source as MediaStreamAudioSourceNode | undefined;
      if(e?.detail?.phase !== 'start') { this.em.off('recording'); this.mine.setVol(0); return; }
      this.em.on('recording', now(), 10 * 60_000);
      if(!src?.context || this.level() === 'static') return;
      let an: AnalyserNode;
      try { an = src.context.createAnalyser(); an.fftSize = 256; src.connect(an); } catch{ return; }
      const buf = new Uint8Array(an.fftSize);
      let last = 0;
      const tick = (t: number) => {
        if(!this.em.has('recording', now())) { try { src.disconnect(an); } catch{ /* uzilgan */ } return; }
        if(t - last > 60) {
          last = t;
          an.getByteTimeDomainData(buf);
          let sum = 0;
          for(let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; sum += v * v; }
          this.mine.setVol(Math.min(1, Math.sqrt(sum / buf.length) * 4));
        }
        recRaf = requestAnimationFrame(tick);
      };
      recRaf = requestAnimationFrame(tick);
    });

    // sherik bilan sinxronizatsiya
    rootScope.addEventListener('peer_typings', ({peerId, typings}: any) => {
      if(!mascotPrefs().behavior.sync || !(Number(peerId) > 0) || !Array.isArray(typings)) return;
      for(const t of typings) {
        const a = t?.action;
        if(a?._ !== 'sendMessageEmojiInteraction' || String(t.userId) !== String(peerId)) continue;
        const p = decodePacket(a.interaction?.data);
        if(p && this.inbox.accept(String(peerId), p, now())) this.onPacket(String(peerId), p);
      }
    });

    // faollik, uyqu, ko'z bilan kuzatish
    const act = () => this.activity();
    ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach((ev) => document.addEventListener(ev, act, {passive: true, capture: true}));
    let raf = 0, lx = 0, ly = 0;
    document.addEventListener('pointermove', (e) => {
      lx = e.clientX; ly = e.clientY;
      if(raf) return;
      raf = requestAnimationFrame(() => { raf = 0; this.gaze(lx, ly, e.pointerType === 'touch' ? 1200 : 0); });
    }, {passive: true});
    document.addEventListener('pointerdown', (e) => this.gaze(e.clientX, e.clientY, 1200), {passive: true, capture: true});
    setInterval(() => {
      const idle = now() - this.lastInput;
      if(idle > 5 * 60_000) { this.em.off('sleepy'); this.em.on('sleep', now()); }
      else if(idle > 90_000) this.em.on('sleepy', now());
    }, 5000);
    // chatlar ro'yxati aylantirilganda xalaqit bermaslik uchun xiralashadi
    let peekT = 0;
    document.addEventListener('scroll', (e) => {
      const t = e.target as HTMLElement;
      if(!t?.closest?.('#column-left')) return;
      this.mineActor.classList.add('tzc-peek');
      clearTimeout(peekT);
      peekT = window.setTimeout(() => this.mineActor.classList.remove('tzc-peek'), 900);
    }, {passive: true, capture: true});
    document.addEventListener('visibilitychange', () => {
      this.stage.classList.toggle('tzc-paused', document.hidden);
      if(!document.hidden) { if(now() - this.lastInput > 60_000) { this.activity(); } this.place(true); }
    });
    window.addEventListener('resize', () => this.place(true));
    (window as any).visualViewport?.addEventListener?.('resize', () => this.place(true));
    matchMedia?.('(prefers-reduced-motion: reduce)').addEventListener?.('change', () => this.applyPrefs());
    new MutationObserver(() => this.place()).observe(document.body, {attributes: true, attributeFilter: ['class']});
    new MutationObserver(() => this.applyPrefs()).observe(document.documentElement, {attributes: true, attributeFilter: ['class']});
  }
  activity() {
    const was = this.em.has('sleep', now()) || this.em.has('sleepy', now());
    this.lastInput = now();
    if(was) { this.em.off('sleep'); this.em.off('sleepy'); this.emit('app_open'); }
  }
  private gaze(px: number, py: number, hold: number) {
    const r = this.mineActor.getBoundingClientRect();
    if(!r.width) return;
    this.mine.lookAt((px - (r.left + r.width / 2)) / 260, (py - (r.top + r.height * 0.45)) / 260, hold);
    if(this.peerActor && this.peer) {
      const q = this.peerActor.getBoundingClientRect();
      this.peer.lookAt(-(px - (q.left + q.width / 2)) / 260, (py - (q.top + q.height * 0.45)) / 260, hold);
    }
  }

  // ------------------------------------------------ real vaqt sinxronizatsiyasi
  canSend(peerId: string): boolean {
    const b = mascotPrefs().behavior;
    if(!b.sync || !this.visible() || !(Number(peerId) > 0) || String(peerId) === String((rootScope as any).myId)) return false;
    return !syncBlocked();
  }
  private sayHello(peerId: string, again = false) {
    if(!this.canSend(peerId)) return;
    const info = this.peers.get(peerId) || {look: null, seen: 0, helloAt: 0, answeredAt: 0};
    if(!again && now() - info.helloAt < 5 * 60_000) return;
    info.helloAt = now();
    this.peers.set(peerId, info);
    const m = myMood();
    this.send(peerId, {k: 'hello', n: nonce(), l: encodeLook(effectiveLook()), nm: mascotPrefs().behavior.name, ...(m ? {m} : {})});
  }
  send(peerId: string, p: Packet) {
    if(!this.canSend(peerId)) return;
    this.outbox.push(peerId, p, now());
    this.pump();
  }
  pump() {
    clearTimeout(this.pumpT);
    const x = this.outbox.take(now(), !this.offline && navigator.onLine !== false);
    if(x) transport.send(x.peer, x.p).catch((e: any) => {
      const m = /FLOOD_WAIT_(\d+)/.exec(String(e?.type || e?.message || ''));
      if(m) this.outbox.flood(+m[1], now());
    });
    if(this.outbox.size) this.pumpT = window.setTimeout(() => this.pump(), 350);
  }
  onPacket(peerId: string, p: Packet) {
    if(!this.visible()) return;                                                 // Tozachi o'chirilgan: sherikniki ham chiqmaydi
    const info = this.peers.get(peerId) || {look: null, seen: 0, helloAt: 0, answeredAt: 0};
    info.seen = now();
    if(p.l) info.look = decodeLook(p.l);
    if(p.nm) info.name = p.nm;
    const helloAnswered = now() - info.answeredAt < 60_000;
    this.peers.set(peerId, info);
    if(p.m) info.mood = p.m;
    if(p.k === 'emo' && p.m) info.mood = p.m;
    const r = reactTo(p, {myLastJoyAt: this.myLastJoyAt, now: now(), autoReply: mascotPrefs().behavior.autoReply, myLook: encodeLook(effectiveLook()), myMood: myMood(), helloAnswered});
    if(r.reply?.k === 'hello') r.reply.nm = mascotPrefs().behavior.name;
    if(p.k === 'hello' && r.reply) info.answeredAt = now();
    if(p.k === 'hello' && !info.counted) { info.counted = true; this.reward(bumpStats((st) => ({...st, synced: st.synced + 1}))); }
    if(r.myState === 'together') this.reward(bumpStats((st) => ({...st, together: st.together + 1})));
    const here = peerId === this.chatPeer && (this.screen === 'chat' || (innerWidth > 600 && this.screen === 'chatlist'));
    if(p.k === 'visit') {
      this.receiveVisit(peerId, p, info.look);
      if(r.reply) setTimeout(() => this.send(peerId, r.reply!), 1800);
      syncLog.push({dir: 'in', peer: peerId, k: p.k, e: p.e, r: p.r, at: now()});
      return;
    }
    if(here) {
      this.showPeer(true, info.look);
      this.peer?.setMood(info.mood || null);
      if(r.peerState) this.playPeer(r.peerState);
      if(r.myState) setTimeout(() => this.em.play(r.myState!, now(), 'sync'), p.k === 'heart' ? 450 : 250);
      if(p.k === 'bye') setTimeout(() => { if(this.chatPeer === peerId) this.showPeer(false); }, 2200);
      this.peerShownAt = now();
    } else if(p.k !== 'hello') this.emit('message_elsewhere');
    if(r.reply) this.send(peerId, r.reply);
    syncLog.push({dir: 'in', peer: peerId, k: p.k, e: p.e, r: p.r, at: now()});
  }
  /** Foydalanuvchi paneldan harakat tanladi: o'zimizda darrov o'ynaydi, ochiq shaxsiy chatdagi sherikka yuboriladi. */
  action(k: Exclude<SyncKind, 'hello' | 'emo' | 'visit'>) {
    const local: Record<typeof k, StateName> = {wave: 'wave', heart: 'heart', jump: 'jump', greet: 'hello', joy: 'joy', surprise: 'surprise', bye: 'bye'};
    if(k === 'joy') this.myLastJoyAt = now();
    this.em.play(local[k], now(), 'me' + now());
    if(this.chatPeer) this.send(this.chatPeer, {k, n: nonce()});
  }
  emotion(e: Emotion, keep = false) {
    this.em.play(`emo_${e}`, now(), 'me' + now());
    if(keep) { setMood(e); this.say(`Bugungi kayfiyatim: ${EMOTION_ICON[e]} ${EMOTION_LABEL[e]}`, 3000); }
    if(this.chatPeer) this.send(this.chatPeer, {k: 'emo', n: nonce(), e, ...(keep ? {m: e} : {})});
  }

  // ------------------------------------------------ Tozachiga tegish: hissiyotlar paneli
  private bindActor() {
    let pressT = 0, long = false;
    const a = this.mineActor;
    a.addEventListener('pointerdown', () => { long = false; pressT = window.setTimeout(() => { long = true; hideFor(60); toast('Tozachi 1 soatga yashirildi.', 'Qaytarish', () => hideFor(0)); }, 650); });
    const cancel = () => clearTimeout(pressT);
    a.addEventListener('pointerup', cancel); a.addEventListener('pointerleave', cancel); a.addEventListener('pointercancel', cancel);
    a.addEventListener('click', () => { if(long) return; this.emit('tap'); this.openSheet(); });
    a.addEventListener('keydown', (e) => { if(e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.openSheet(); } });
    a.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  openSheet() {
    document.querySelector('.tzc-sheet-back')?.remove();
    const back = h('div', 'tzc-sheet-back');
    const sheet = h('div', 'tzc-sheet');
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-label', 'Tozachi');
    const close = () => { sheet.classList.remove('on'); setTimeout(() => back.remove(), 220); };
    back.addEventListener('click', (e) => { if(e.target === back) close(); });
    const chip = (icon: string, label: string, fn: () => void) => {
      const b = h('button', 'tzc-chip', h('b', '', icon), label) as HTMLButtonElement;
      b.type = 'button';
      b.onclick = () => { fn(); close(); };
      return b;
    };
    const peerId = this.chatPeer;
    const pri = Number(peerId) > 0 && String(peerId) !== String((rootScope as any).myId);
    const linked = pri && this.peers.get(peerId)?.seen && now() - this.peers.get(peerId)!.seen < 10 * 60_000;
    let note = '';
    if(!pri) note = 'Birgalikdagi harakatlar shaxsiy chatda ishlaydi. Hozir faqat sizning Tozachingiz bajaradi.';
    else if(syncBlocked()) note = syncBlockedReason();
    else if(!mascotPrefs().behavior.sync) note = 'Sinxronizatsiya o\'chiq (Tozachi sozlamalari).';
    else if(linked) note = 'Suhbatdoshning Tozachisi ulangan: harakatlar unga ham real vaqtda boradi.';
    else note = 'Suhbatdosh Toza\'da shu chatni ochsa, uning Tozachisi ham javob beradi.';
    const keep = h('input') as HTMLInputElement;
    keep.type = 'checkbox';
    keep.checked = !!myMood();
    const keepRow = h('label', 'tzc-keep', keep, 'Kun bo\'yi kayfiyatim sifatida qoldirish (suhbatdoshlar ham ko\'radi)');
    const emo = h('div', 'tzc-grid', ...EMOTIONS.map((e) => chip(EMOTION_ICON[e], EMOTION_LABEL[e], () => this.emotion(e, keep.checked))));
    const together = h('div', 'tzc-grid', ...(Object.keys(SYNC_LABEL) as (keyof typeof SYNC_LABEL)[]).map((k) => chip(SYNC_LABEL[k][0], SYNC_LABEL[k][1], () => this.action(k))));
    const settingsBtn = h('button', '', 'Sozlash') as HTMLButtonElement;
    settingsBtn.onclick = () => { close(); import('./mascot-ui').then((m) => m.openMascotSettings()); };
    const stickBtn = h('button', '', 'Stikerlar') as HTMLButtonElement;
    stickBtn.onclick = () => { close(); import('./mascot-ui').then((m) => m.openMascotSettings('stickers')); };
    const hideBtn = h('button', '', '1 soat yashirish') as HTMLButtonElement;
    hideBtn.onclick = () => { close(); hideFor(60); toast('Tozachi 1 soatga yashirildi.', 'Qaytarish', () => hideFor(0)); };
    const offBtn = h('button', '', 'O\'chirish') as HTMLButtonElement;
    offBtn.onclick = () => { close(); setMascotPrefs({behavior: {on: false}}); toast('Tozachi o\'chirildi. Yoqish: Toza sozlamalari → «Tozachini ko\'rsatish».', 'Qaytarish', () => setMascotPrefs({behavior: {on: true, hiddenUntil: 0}})); };
    const canVisit = pri && this.canSend(peerId);
    const visitSec = canVisit ? [h('h4', '', `${mascotPrefs().behavior.name} mehmonga borsin`),
      h('div', 'tzc-note', 'Tozachingiz ekraningizdan chiqib, suhbatdosh telefoniga o\'tadi va tanlangan gapni aytib qaytadi (suhbatdoshda Toza ochiq bo\'lsa).'),
      h('div', 'tzc-grid', ...VISIT_LINES.map(([ic, tx], i) => chip(ic, tx, () => this.visit(i))))] : [];
    sheet.append(h('div', 'tzc-title', `${mascotPrefs().behavior.name}`), ...visitSec, h('h4', '', 'Birgalikda'), h('div', 'tzc-note', note), together, h('h4', '', 'Hissiyot'), keepRow, emo, h('div', 'tzc-row', settingsBtn, stickBtn, hideBtn, offBtn));
    back.append(sheet);
    document.body.append(back);
    requestAnimationFrame(() => requestAnimationFrame(() => sheet.classList.add('on')));
  }
}

// ---------------------------------------------------------------- transport (Telegram real vaqt kanali)
export const syncLog: {dir: 'in' | 'out'; peer: string; k: string; e?: string; r?: 1; at: number}[] = [];
function lastServerMid(peerId: string): number {
  // rasmiy ilovalar `msg_id` bo'yicha pufakchani qidiradi; `a: []` bo'sh bo'lgani uchun hech narsa o'ynamaydi
  let best = 0;
  if(companion?.chatPeer === peerId) {
    document.querySelectorAll<HTMLElement>('#column-center .chat.active .bubbles-inner .bubble[data-mid]').forEach((b) => {
      const m = Number(b.dataset.mid);
      if(Number.isInteger(m) && m > best && m < 2 ** 31) best = m;
    });
  }
  return best;
}
export const transport = {
  async send(peerId: string, p: Packet): Promise<void> {
    const mgr = (rootScope as any).managers;
    const peer = await mgr.appPeersManager.getInputPeerById(Number(peerId));
    await mgr.apiManager.invokeApi('messages.setTyping', {
      peer,
      action: {_: 'sendMessageEmojiInteraction', emoticon: '✨', msg_id: lastServerMid(peerId), interaction: {_: 'dataJSON', data: encodePacket(p)}}
    });
    syncLog.push({dir: 'out', peer: peerId, k: p.k, e: p.e, r: p.r, at: now()});
  }
};

// Ko'rinmas rejim (yozmoqda / onlayn yashirish) yoqilgan bo'lsa yubormaymiz: aks holda sherik faolligingizni bilib qoladi.
// Play ilovasidagi qoidalar rejimida ham sinxronizatsiya o'chiq (faqat o'zingizning Tozachingiz).
export function syncBlocked(): boolean {
  try { if(isStrict()) return true; } catch{ /* yo'q */ }
  try { const f = getFlags(); if(f.noTyping || f.noOnline) return true; } catch{ /* yo'q */ }
  return false;
}
export function syncBlockedReason(): string {
  try { if(isStrict()) return 'Play ilovasida birgalikdagi harakatlar o\'chiq: faqat o\'zingizning Tozachingiz.'; } catch{ /* yo'q */ }
  return 'Ko\'rinmas rejim («yozmoqda» yoki «onlayn» yashirish) yoqilgan: sherikka hech narsa yuborilmaydi, kelganlari ko\'rinadi.';
}

// ---------------------------------------------------------------- yashirish va boshqa qurilmaga ko'chirish
/** Pastda qisqa xabar, «Qaytarish» tugmasi bilan (5 soniya). */
export function toast(text: string, action = '', fn?: () => void) {
  document.querySelector('.tzc-toast')?.remove();
  const t = h('div', 'tzc-toast', h('span', '', text));
  t.setAttribute('role', 'status');
  if(action && fn) { const b = h('button', '', action) as HTMLButtonElement; b.type = 'button'; b.onclick = () => { fn(); t.remove(); }; t.append(b); }
  document.body.append(t);
  requestAnimationFrame(() => requestAnimationFrame(() => t.classList.add('on')));
  setTimeout(() => { t.classList.remove('on'); setTimeout(() => t.remove(), 250); }, 5000);
}
export function hideFor(minutes: number) { setMascotPrefs({behavior: minutes ? {hiddenUntil: now() + minutes * 60_000} : {hiddenUntil: 0, on: true}}); setTimeout(() => companion?.place(true), minutes * 60_000 + 500); }

/** Ko'rinish sozlamalari Toza zaxirasiga (shifrlangan, serverda, tiklash kodi bilan) yoziladi: yangi qurilmada zaxira tiklansa Tozachi ham qaytadi.
 *  Zaxira ombori hooks.ts dan beriladi (bu modul tweb'ning og'ir qismlarini o'zi yuklamaydi). */
export const CLOUD_KEY = '~tozachi';
export type CloudDeps = {store: {put(m: any, dirty: boolean): Promise<void>; get(k: string): Promise<any>}; backupOn: () => boolean};
let cloud: CloudDeps | null = null;
async function saveToCloud() {
  if(!cloud?.backupOn()) return;
  const p = mascotPrefs();
  await cloud.store.put({k: CLOUD_KEY, peerId: '~', mid: 0, date: Math.floor(Date.now() / 1000), text: JSON.stringify({look: p.look, behavior: {...p.behavior, hiddenUntil: 0}, u: p.u, img: p.img}), u: p.u || Date.now()}, true);
}
async function loadFromCloud() {
  try {
    const rec: any = await cloud?.store.get(CLOUD_KEY);
    if(!rec?.text) return;
    const local = mascotPrefs();
    const merged = mergePrefs(local, sanitizePrefs(JSON.parse(rec.text)));
    if(merged === local) return;
    prefsCache = merged;
    try { localStorage.setItem(LS, JSON.stringify(merged)); } catch{ /* yopiq */ }
    window.dispatchEvent(new Event(PREFS_EVENT));
  } catch{ /* zaxira yo'q */ }
}

// ---------------------------------------------------------------- chat ichida joy ajratish (xabarlar Tozachi ostida qolmasin)
const RESERVE_CSS = `
html.tzc-chat #column-center .chat.active .bubbles-inner::after{content:"";display:block;height:46px;flex:none}
html.tzc-list #column-left .chatlist::after{content:"";display:block;height:76px}
`;

let companion: Companion | null = null;
export const tozachi = () => companion;
export function startMascot(deps?: CloudDeps) {
  if(deps) cloud = deps;
  if(companion || typeof document === 'undefined') return;
  companion = new Companion();
  companion.start();
  (window as any).__tozachi = companion;
  setTimeout(() => loadFromCloud(), 4000);
  window.addEventListener('toza-restored', () => loadFromCloud());
}
