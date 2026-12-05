// Tozachi sozlamalari (Toza sozlamalari → Ko'rish → Tozachi): tana, yuz, aksessuarlar, xarakter, harakat tezligi va kuchi,
// Reduce Motion, vaqtincha yashirish, sinxronizatsiya. O'zgarish darhol namunada va ekrandagi Tozachida ko'rinadi.
import {ensureStyle} from './style';
import {icon} from './icons';
import {
  ACHIEVEMENTS, lockOf,
  ACCENT_COLORS, BODY_COLORS, CHARACTERS, EXTRAS, EYES, EYE_COLORS, HATS, MARKS, MIMICS, MOUTHS, NECKS, OUTFITS, SHAPES, SIZES, stateDef
} from './mascot-core';
import type {Behavior, Look, StateName, Unlock} from './mascot-core';
import {PREFS_EVENT, View, effectiveLook, hideFor, isPremium, mascotPrefs, mascotStats, setMascotPrefs, syncBlocked, syncBlockedReason, todayHoliday} from './mascot';
import {MASCOT_CSS} from './mascot-css';

const L: Record<string, string> = {
  drop: 'Tomchi', round: 'Yumaloq', tall: 'Baland', s: 'Kichik', m: 'O\'rta', l: 'Katta',
  star: 'Yulduz', heart: 'Yurak', moon: 'Oy', none: 'Yo\'q',
  oval: 'Oval', big: 'Katta', calm: 'Sokin', smile: 'Tabassum', grin: 'Kulgi', small: 'Kichik',
  soft: 'Yumshoq', normal: 'Odatiy', strong: 'Kuchli',
  cap: 'Kepka', hat: 'Shlyapa', beanie: 'Telpak', crown: 'Toj', propeller: 'Parrak',
  bandana: 'Bandana', scarf: 'Sharf', bow: 'Kapalak', tee: 'Futbolka', hoodie: 'Xudi',
  sparkle: 'Yulduzcha', flower: 'Gul', blush: 'Qizarish',
  santa: 'Qor bobo', doppi: 'Do\'ppi', snow: 'Qor', lantern: 'Fonus', tulips: 'Lola',
  cheerful: 'Quvnoq', calm2: 'Tinch', active: 'Faol', serious: 'Jiddiy', sleepy: 'Uyquchan'
};
const label = (k: string, ctx = '') => (ctx === 'char' && k === 'calm' ? L.calm2 : L[k] || k);

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', ...kids: (Node | string)[]) => {
  const e = document.createElement(tag);
  if(cls) e.className = cls;
  kids.forEach((k) => e.append(k));
  return e;
};

/** Qulf: yutuq yoki Premium kerak bo'lsa tugma xira va 🔒, bosilsa nima kerakligini aytadi. */
let lockNote: (t: string) => void = () => undefined;
function lockText(u: Unlock): string {
  const l = lockOf(u, mascotStats(), isPremium());
  if(!l) return '';
  return l.by === 'premium' ? 'Toza Premium («To\'liq tarif») bilan ochiladi.' : `Yutuq kerak: ${l.a.icon} ${l.a.title} (${Math.min(l.a.value(mascotStats()), l.a.goal)}/${l.a.goal}).`;
}
function choice<T extends string | number>(opts: [T, string][], get: () => T, set: (v: T) => void, kind?: Unlock['kind']) {
  const wrap = el('div', 'tz-seg tz-seg-on');
  wrap.setAttribute('role', 'radiogroup');
  const paint = () => wrap.querySelectorAll('button').forEach((b) => { const on = (b as HTMLElement).dataset.v === String(get()); b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); });
  for(const [v, t] of opts) {
    const lock = kind ? lockText({kind, value: String(v)}) : '';
    const b = el('button', lock ? 'tzc-locked' : '', t, ...(lock ? [el('span', 'tzc-lock', '🔒')] : [])) as HTMLButtonElement;
    b.type = 'button'; b.dataset.v = String(v); b.setAttribute('role', 'radio');
    if(lock) b.title = lock;
    b.onclick = () => { if(lock) { lockNote(lock); return; } set(v); paint(); };
    wrap.append(b);
  }
  paint();
  return wrap;
}
function swatches(colors: readonly string[], get: () => string, set: (v: string) => void, name: string, kind?: Unlock['kind']) {
  const wrap = el('div', 'tzc-swatches');
  wrap.setAttribute('role', 'radiogroup');
  wrap.setAttribute('aria-label', name);
  const paint = () => wrap.querySelectorAll<HTMLButtonElement>('button').forEach((b) => { const on = b.dataset.v === get(); b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); });
  for(const c of colors) {
    const lock = kind ? lockText({kind, value: c}) : '';
    const b = el('button', 'tzc-sw' + (lock ? ' tzc-locked' : '')) as HTMLButtonElement;
    b.type = 'button'; b.dataset.v = c; b.style.background = c; b.setAttribute('role', 'radio'); b.setAttribute('aria-label', c + (lock ? ' (qulflangan)' : ''));
    b.onclick = () => { if(lock) { lockNote(lock); return; } set(c); paint(); };
    wrap.append(b);
  }
  paint();
  return wrap;
}
function check(text: string, sub: string, get: () => boolean, set: (v: boolean) => void, ic = 'spark') {
  const sw = el('span', 'tz-sw');
  const row = el('div', 'tz-row tz-click', el('span', 'tz-ic', icon(ic)), el('div', 'tz-tx', text, ...(sub ? [el('div', 'tz-sub', sub)] : [])), sw);
  row.setAttribute('role', 'switch'); row.tabIndex = 0;
  const paint = () => { sw.classList.toggle('on', get()); row.setAttribute('aria-checked', String(get())); };
  row.onclick = () => { set(!get()); paint(); };
  row.onkeydown = (e) => { if(e.key === ' ' || e.key === 'Enter') { e.preventDefault(); row.click(); } };
  paint();
  return row;
}
const sec = (head: string, ...k: Node[]) => el('div', 'tz-sec', el('b', '', head), ...k);
const hint = (t: string) => el('div', 'tz-hint', t);

/** Sozlamalar sahifasining ichi (Toza sozlamalari oynasiga ham, alohida oynaga ham qo'yiladi). */
export function mascotSettingsView(focus = ''): HTMLElement {
  if(!document.getElementById('tzc-style')) {
    const st = document.createElement('style'); st.id = 'tzc-style'; st.textContent = MASCOT_CSS; document.head.append(st);
  }
  const look = () => mascotPrefs().look, beh = () => mascotPrefs().behavior;
  const setL = (p: Partial<Look>) => { setMascotPrefs({look: p}); preview.setLook(effectiveLook(look())); };
  const setB = (p: Partial<Behavior>) => { setMascotPrefs({behavior: p}); preview.setTempo(beh().speed, {low: 0.55, normal: 1, high: 1.4}[beh().intensity]); paintHidden(); };

  const preview = new View(effectiveLook(look()));
  preview.setTempo(beh().speed, {low: 0.55, normal: 1, high: 1.4}[beh().intensity]);
  const box = el('div', 'tzc-preview', preview.el);
  const lockMsg = el('div', 'tz-hint');
  lockMsg.setAttribute('role', 'status');
  lockNote = (t) => { lockMsg.textContent = '🔒 ' + t; preview.set('emo_thinking'); setTimeout(() => preview.set('idle'), 1500); };
  const hol = todayHoliday();
  let t = 0;
  const show = (s: StateName) => {
    clearTimeout(t);
    preview.set(s);
    t = window.setTimeout(() => preview.set('idle'), Math.max(1600, stateDef(s).ms || 2600) / beh().speed);
  };
  const cycle: StateName[] = ['emo_happy', 'emo_excited', 'emo_love', 'emo_surprised', 'emo_thinking', 'emo_sad', 'emo_sleepy', 'emo_confused', 'emo_angry', 'emo_curious', 'emo_waiting'];
  let ci = 0;
  preview.el.addEventListener('click', () => show(cycle[ci++ % cycle.length]));
  const blink = window.setInterval(() => { if(!box.isConnected) { clearInterval(blink); return; } preview.blink(Math.random() < 0.2); }, 3200);

  const tests: [StateName, string][] = [['greet', 'Salom'], ['typing', 'Yozish'], ['longtyping', 'Uzun matn'], ['send', 'Yuborish'], ['waiting', 'Kutish'], ['received', 'Javob keldi'],
    ['clean', 'O\'chirish'], ['fix', 'Tahrir'], ['search', 'Qidiruv'], ['backup', 'Zaxira'], ['offline', 'Internet yo\'q'], ['error', 'Xato'], ['success', 'Muvaffaqiyat'],
    ['sleep', 'Uyqu'], ['wave', 'Qo\'l silkitish'], ['heart', 'Yurakcha'], ['together', 'Birga']];
  const testRow = el('div', 'tzc-test', ...tests.map(([s, txt]) => { const b = el('button', '', txt) as HTMLButtonElement; b.type = 'button'; b.onclick = () => show(s); return b; }));

  const hiddenNote = el('div', 'tz-hint');
  const unhide = el('button', '', 'Hozir qaytarish') as HTMLButtonElement;
  unhide.type = 'button';
  unhide.onclick = () => { hideFor(0); paintHidden(); };
  const paintHidden = () => {
    const u = beh().hiddenUntil;
    const on = u > Date.now();
    hiddenNote.textContent = on ? `Yashirilgan: ${new Date(u).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})} gacha` : '';
    unhide.hidden = !on;
  };
  const hideBtns = el('div', 'tzc-test',
    ...([[60, '1 soatga yashirish'], [8 * 60, '8 soatga']] as [number, string][]).map(([m, txt]) => { const b = el('button', '', txt) as HTMLButtonElement; b.type = 'button'; b.onclick = () => { hideFor(m); paintHidden(); }; return b; }),
    unhide);
  paintHidden();

  const syncNote = syncBlocked() ? hint(syncBlockedReason()) : hint('Shaxsiy chatda ikkala tomonda Toza ochiq bo\'lsa, Tozachilar bir-birini ko\'radi va harakatlarga javob beradi. Telegram\'ning real vaqt kanali orqali faqat harakat nomi boradi (masalan, «qo\'l silkitish»): xabar matni, chat nomi va boshqa ma\'lumot yuborilmaydi.');

  const view = el('div', 'tzc-settings',
    box,
    hint('Tozachiga tegsangiz hissiyotlar almashadi. Pastdagi tugmalar har bir holatni ko\'rsatadi.'),
    testRow,
    sec('Asosiy',
      check('Tozachi', 'Ekrandagi jonli hamroh. Ilovada nima bo\'layotganiga javob beradi.', () => beh().on, (v) => setB({on: v}), 'spark'),
      el('b', '', 'Qaysi tomonda'),
      choice<Behavior['side']>([['left', 'Chapda'], ['right', 'O\'ngda']], () => beh().side, (v) => setB({side: v})),
      el('b', '', 'Vaqtincha yashirish'), hideBtns, hiddenNote),
    sec('Tana',
      el('b', '', 'Tana rangi'), swatches(BODY_COLORS, () => look().body, (v) => setL({body: v}), 'Tana rangi'),
      el('b', '', 'Bezak rangi'), swatches(ACCENT_COLORS, () => look().accent, (v) => setL({accent: v}), 'Bezak rangi', 'accent'),
      el('b', '', 'Shakli'), choice(SHAPES.map((v) => [v, label(v)] as [Look['shape'], string]), () => look().shape, (v) => setL({shape: v})),
      el('b', '', 'Hajmi'), choice(SIZES.map((v) => [v, label(v)] as [Look['size'], string]), () => look().size, (v) => setL({size: v})),
      el('b', '', 'Peshonadagi belgi'), choice(MARKS.map((v) => [v, label(v)] as [Look['mark'], string]), () => look().mark, (v) => setL({mark: v}))),
    sec('Yuz',
      el('b', '', 'Ko\'z shakli'), choice(EYES.map((v) => [v, label(v)] as [Look['eyes'], string]), () => look().eyes, (v) => setL({eyes: v})),
      el('b', '', 'Ko\'z rangi'), swatches(EYE_COLORS, () => look().eyeColor, (v) => setL({eyeColor: v}), 'Ko\'z rangi'),
      el('b', '', 'Og\'iz'), choice(MOUTHS.map((v) => [v, label(v)] as [Look['mouth'], string]), () => look().mouth, (v) => setL({mouth: v})),
      el('b', '', 'Mimika kuchi'), choice(MIMICS.map((v) => [v, label(v)] as [Look['mimic'], string]), () => look().mimic, (v) => setL({mimic: v}))),
    sec('Aksessuarlar',
      check('Ko\'zoynak', '', () => look().glasses, (v) => setL({glasses: v}), 'eye'),
      check('Quloqchin', '', () => look().headphones, (v) => setL({headphones: v}), 'mic'),
      el('b', '', 'Bosh kiyim'), choice(HATS.map((v) => [v, label(v)] as [Look['hat'], string]), () => look().hat, (v) => setL({hat: v}), 'hat'),
      el('b', '', 'Bo\'yin'), choice(NECKS.map((v) => [v, label(v)] as [Look['neck'], string]), () => look().neck, (v) => setL({neck: v}), 'neck'),
      el('b', '', 'Kiyim'), choice(OUTFITS.map((v) => [v, label(v)] as [Look['outfit'], string]), () => look().outfit, (v) => setL({outfit: v}), 'outfit'),
      el('b', '', 'Maxsus bezak'), choice(EXTRAS.map((v) => [v, label(v)] as [Look['extra'], string]), () => look().extra, (v) => setL({extra: v}), 'extra'),
      lockMsg),
    sec('Xarakter',
      choice(CHARACTERS.map((v) => [v, label(v, 'char')] as [Look['character'], string]), () => look().character, (v) => setL({character: v})),
      hint('Xarakter bo\'sh turgandagi harakatlarni belgilaydi: faol tez-tez sakraydi, tinch va jiddiy kamroq qimirlaydi, uyquchan esnaydi.')),
    sec('Harakat',
      el('b', '', 'Tezlik'), choice<number>([[0.8, 'Sekin'], [1, 'O\'rtacha'], [1.25, 'Tez']], () => beh().speed, (v) => setB({speed: v})),
      el('b', '', 'Kuchi'), choice<Behavior['intensity']>([['low', 'Yengil'], ['normal', 'Odatiy'], ['high', 'Kuchli']], () => beh().intensity, (v) => setB({intensity: v})),
      el('b', '', 'Harakatni kamaytirish'), choice<Behavior['motion']>([['auto', 'Avto'], ['reduced', 'Kamaytirilgan']], () => beh().motion, (v) => setB({motion: v})),
      hint('Avto: telefonda «Harakatni kamaytirish» yoqilgan bo\'lsa Tozachi o\'zi harakatsiz bo\'ladi (faqat yuz ifodasi almashadi). Kuchsiz qurilmada nafas olish va takroriy effektlar o\'chadi.')),
    sec('Yutuqlar', ...achievementRows(), hint('Har bir yutuq yangi aksessuar ochadi. Toj, xudi va ikki maxsus rang — Toza Premium («To\'liq tarif») bilan.')),
    sec('Bayramlar',
      check('Bayram liboslari', 'Yangi yil (25-dekabr – 7-yanvar), Navro\'z (18–24-mart), Ramazon va Ramazon hayitida Tozachi maxsus libos kiyadi.' + (hol ? ` Bugun: ${hol}.` : ''), () => beh().holidays, (v) => { setB({holidays: v}); preview.setLook(effectiveLook(look())); }, 'spark')),
    stickersSec(),
    sec('Boshqa Toza foydalanuvchilari bilan',
      check('Sinxronizatsiya', 'Suhbatdoshning Tozachisi bilan real vaqtda salomlashish, yurakcha, birga sakrash.', () => beh().sync, (v) => setB({sync: v}), 'users'),
      check('Avtomatik javob', 'Sherik qo\'l silkitsa yoki yurakcha yuborsa, Tozachingiz o\'zi javob qaytaradi.', () => beh().autoReply, (v) => setB({autoReply: v}), 'chat'),
      syncNote),
    sec('Boshqa qurilmada',
      hint('Tozachi ko\'rinishi Toza zaxirasi yoqilgan bo\'lsa shifrlangan holda zaxiraga yoziladi: yangi qurilmada tiklash kodi bilan zaxira tiklansa, Tozachingiz ham qaytadi. Sozlamalar zaxira fayliga ham kiradi.'))
  );
  if(focus === 'stickers') requestAnimationFrame(() => view.querySelector('.tzc-stk')?.scrollIntoView({block: 'start'}));
  const onPrefs = () => { if(!view.isConnected) window.removeEventListener(PREFS_EVENT, onPrefs); else paintHidden(); };
  window.addEventListener(PREFS_EVENT, onPrefs);
  return view;
}

function achievementRows(): HTMLElement[] {
  const st = mascotStats();
  return ACHIEVEMENTS.map((a) => {
    const v = Math.min(a.value(st), a.goal), done = v >= a.goal;
    const bar = el('div', 'tzc-bar', el('span'));
    (bar.firstChild as HTMLElement).style.width = Math.round(v / a.goal * 100) + '%';
    const what = label(a.unlock.kind === 'accent' ? 'rang' : a.unlock.value);
    return el('div', 'tzc-ach' + (done ? ' done' : ''), el('i', '', a.icon),
      el('div', 'tz-tx', a.title + (done ? ' ✓' : ''), el('div', 'tz-sub', `${done ? 'Ochildi' : `${v}/${a.goal} · ochiladi`}: ${a.unlock.kind === 'accent' ? 'maxsus rang' : what}`), bar));
  });
}
function stickersSec(): HTMLElement {
  const grid = el('div', 'tzc-stk-grid');
  grid.setAttribute('style', 'display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin:8px 0');
  const status = el('div', 'tz-hint');
  status.setAttribute('role', 'status');
  const make = el('button', 'tz-main', 'Telegram\'da stikerlar to\'plami yaratish') as HTMLButtonElement;
  make.type = 'button';
  const linkBox = el('div', '');
  const showLink = (short: string) => {
    const a = el('a', '', 'Stikerlarni ochish: t.me/addstickers/' + short) as HTMLAnchorElement;
    a.href = 'https://t.me/addstickers/' + short; a.target = '_blank'; a.rel = 'noopener';
    linkBox.replaceChildren(a);
  };
  const box = el('div', 'tz-sec tzc-stk', el('b', '', 'Stikerlar'),
    hint('Tozachingizning 16 ta holatidan Telegram stikerlar to\'plami: Toza\'si yo\'q do\'stlaringiz ham ko\'radi va qo\'shib oladi. To\'plam sizning akkauntingizga tegishli bo\'ladi, rasmlar shu qurilmada chiziladi.'),
    grid, make, status, linkBox);
  let drawn = false;
  const draw = async() => {
    if(drawn) return; drawn = true;
    try {
      const m = await import('./mascot-stickers');
      const urls = await m.stickerPreviews(effectiveLook());
      grid.replaceChildren(...urls.map((u) => { const i = el('img') as HTMLImageElement; i.src = u; i.alt = ''; i.setAttribute('style', 'width:100%;aspect-ratio:1;border-radius:12px;background:var(--background-color,#f4f4f5)'); return i; }));
      const saved = m.savedPack();
      if(saved) showLink(saved.short);
    } catch(e: any) { status.textContent = 'Namunani chizib bo\'lmadi: ' + (e?.message || e); }
  };
  if('IntersectionObserver' in window) new IntersectionObserver((en, o) => { if(en.some((x) => x.isIntersecting)) { o.disconnect(); draw(); } }).observe(box);
  else draw();
  make.onclick = async() => {
    make.disabled = true;
    try {
      const m = await import('./mascot-stickers');
      const short = await m.createPack(effectiveLook(), 'Tozachi', (i, n) => { status.textContent = `Yuklanmoqda: ${i}/${n}`; });
      status.textContent = 'Tayyor! To\'plam Telegram\'da yaratildi.';
      showLink(short);
      window.dispatchEvent(new CustomEvent('tozachi', {detail: {type: 'success'}}));
    } catch(e: any) {
      status.textContent = 'Yaratib bo\'lmadi: ' + (e?.type || e?.message || e);
      window.dispatchEvent(new CustomEvent('tozachi', {detail: {type: 'error'}}));
    } finally { make.disabled = false; }
  };
  return box;
}

/** Hissiyotlar panelidan «Sozlash» yoki «Stikerlar»: alohida oyna. */
export function openMascotSettings(focus = '') {
  ensureStyle();
  const back = el('div', 'tz-back');
  const panel = el('div', 'tz-pop');
  const close = () => back.remove();
  const x = el('button', 'tz-x', '✕') as HTMLButtonElement;
  x.onclick = close;
  back.addEventListener('mousedown', (e) => { if(e.target === back) close(); });
  panel.append(el('div', 'tz-head', el('b', '', 'Tozachi'), x), mascotSettingsView(focus));
  (panel.firstChild as HTMLElement).setAttribute('style', 'display:flex;align-items:center;justify-content:space-between;');
  back.append(panel);
  document.body.append(back);
}
