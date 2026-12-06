// Toza sozlamalari oynasi (chap menyu → «Toza sozlamalari»): ko'rinmas rejim, bir martalik media, hikoyalarni saqlash,
// kalit so'zlar, lotin/kirill. Hammasi shu brauzerda saqlanadi.
import rootScope from '@lib/rootScope';
import appDownloadManager from '@lib/appDownloadManager';
import choosePhotoSize from '@lib/appManagers/utils/photos/choosePhotoSize';
import getPeerId from '@lib/appManagers/utils/peers/getPeerId';
import {ensureStyle} from './style';
import {bizState} from './biz';
import {isPlayApp, isStrict} from './play';
import {archive, watching, setWatching, peerTitle, updateReadButton} from './hooks';
import {getFlags, keywordsOn, keywordsRaw, saveOnceOn, setFlags, setKeywords, setKeywordsOn, setSaveOnce} from './prefs';
import type {TozaFlags} from './flags';
import {mediaNode} from './media-view';
import {cyrillicToLatin, latinToCyrillic, parseKeywords} from './tools-core';
import {convertComposer, sendScript, setSendScript, setShowScript, showScript} from './translit';
import type {Script} from './translit';
import {icon} from './icons';
import {FLAGS_EVENT} from './quickbar';
import {eyeCare, setEyeCare} from './eyecare';
import {eyeCareActive} from './tools-core';
import {playerPrefs, setPlayerPrefs} from './player';
import {featureOn, setFeature} from './features';
import {animPrefs, previewAnim, setAnimPrefs} from './anim';
import {currentTier, dsPrefs, feedback, setDsPrefs, tierReason} from './ds';
import type {DsPrefs} from './ds';
import {profileDesignView} from './design';
import {sttSummary} from './stt-ui';
import type {AnimPrefs, AnimSpeed, AnimStyle} from './anim';
import {accMuted, accounts, currentRoute, install, installState, netMode, probeAll, routeLabel, setAccMuted, setNetMode, setSlow, setSlowAuto, slowAuto, slowOn, switchTo} from './net';
import {setTurnConf, turnConf, validTurnUrl} from './call-net';
import {BackupError, backupKey, packBackup, unpackBackup} from './net-core';

const h = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, any> = {}, ...kids: (Node | string)[]) => {
  const el = document.createElement(tag);
  const {style, ...rest} = props;
  Object.assign(el, rest);
  if(style) el.setAttribute('style', style);
  kids.forEach((k) => el.append(k));
  return el;
};
const INPUT = '';
const fmtDate = (s: number) => new Date(s * 1000).toLocaleString();

/** Sozlama qatori: rangli ikonka, nom, izoh va o'ng tomonda almashtirgich (Toza dizayni). */
function check(label: string, sub: string, get: () => boolean, set: (v: boolean) => any, ic = 'read') {
  const sw = h('span', {className: 'tz-sw'});
  const paint = () => { const on = get(); sw.classList.toggle('on', on); row.setAttribute('aria-checked', String(on)); };
  const toggle = async() => { await set(!get()); paint(); };
  const row = h('div', {className: 'tz-row tz-click', role: 'switch', tabIndex: 0,
    onclick: toggle, onkeydown: (e: KeyboardEvent) => { if(e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle(); } }},
  h('span', {className: 'tz-ic'}, icon(ic)), h('div', {className: 'tz-tx'}, label, ...(sub ? [h('div', {className: 'tz-sub'}, sub)] : [])), sw);
  paint();
  (row as any).tzPaint = paint;
  return row;
}
/** Boshqa oynaga o'tadigan qator (o'ngda ›). */
function nav(ic: string, label: string, sub: string, fn: () => any, soft = false) {
  return h('div', {className: 'tz-row tz-click', role: 'button', tabIndex: 0, onclick: fn, onkeydown: (e: KeyboardEvent) => { if(e.key === 'Enter') fn(); }},
    h('span', {className: 'tz-ic' + (soft ? ' tz-soft' : '')}, icon(ic)), h('div', {className: 'tz-tx'}, label, ...(sub ? [h('div', {className: 'tz-sub'}, sub)] : [])), h('span', {className: 'tz-chev'}, icon('chevron', 18)));
}
/** Uch tanlovli tugmalar qatori: O'zgartirmaslik / Lotin / Kirill. */
function seg(get: () => Script, set: (v: Script) => void) {
  return choice<Script>([['off', 'O\'zgartirmaslik'], ['lat', 'Lotin'], ['cyr', 'Кирилл']], get, set);
}
/** Bir nechta tanlovli tugmalar qatori (bittasi tanlanadi). */
function choice<T extends string | number>(opts: [T, string][], get: () => T, set: (v: T) => void) {
  const wrap = h('div', {className: 'tz-seg tz-seg-on', role: 'radiogroup'});
  const ind = h('span', {className: 'tz-seg-ind'}); ind.setAttribute('aria-hidden', 'true');
  // suzuvchi indikator (dizayn tizimi yoqilgan bo'lsa ko'rinadi, aks holda tanlangan tugma o'zi bo'yaladi)
  const move = () => { const b = wrap.querySelector<HTMLElement>('button.on'); if(!b || !b.offsetWidth) return; ind.style.setProperty('--x', b.offsetLeft + 'px'); ind.style.setProperty('--w', b.offsetWidth + 'px'); };
  const paint = () => {
    wrap.querySelectorAll('button').forEach((b) => { const on = (b as HTMLElement).dataset.v === String(get()); b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); });
    requestAnimationFrame(() => { move(); if(!ind.style.getPropertyValue('--w')) setTimeout(move, 80); });
  };
  wrap.append(ind);
  for(const [v, label] of opts) wrap.append(h('button', {type: 'button', role: 'radio', onclick: () => { set(v); paint(); }}, label));
  wrap.querySelectorAll('button').forEach((b, i) => ((b as HTMLElement).dataset.v = String(opts[i][0])));
  paint();
  return wrap;
}
const eyeSummary = () => {
  const e = eyeCare();
  return e.mode === 'off' ? 'O\'chiq' : e.mode === 'on' ? 'Doim yoqilgan' : `Kechqurun ${String(e.from).padStart(2, '0')}:00 – ${String(e.to).padStart(2, '0')}:00`;
};
const animSummary = () => {
  const p = animPrefs();
  return p.on ? `${({soft: 'Yumshoq', pop: 'Sakrash', slide: 'Surilish'} as Record<AnimStyle, string>)[p.style]} · ${({slow: 'sekin', normal: 'o\'rtacha', fast: 'tez'} as Record<AnimSpeed, string>)[p.speed]}` : 'O\'chiq';
};
const dsSummary = () => {
  const p = dsPrefs();
  if(!p.on) return 'O\'chiq: Telegram\'ning asl ko\'rinishi';
  return [p.accent === 'ios' ? 'iOS ko\'k' : 'Mavzu rangi', ({full: 'to\'liq effektlar', lite: 'yengil rejim', off: 'harakatsiz'} as Record<string, string>)[currentTier()]].join(' · ');
};
const scriptSummary = () => {
  const n: Record<Script, string> = {off: '', lat: 'lotinda', cyr: 'kirillda'};
  const a = showScript(), b = sendScript();
  return [a !== 'off' ? `Chat ${n[a]}` : '', b !== 'off' ? `Yuborish ${n[b]}` : ''].filter(Boolean).join(' · ') || 'Alt+K / Alt+L, avtomatik rejim o\'chiq';
};
/** Faqat ma'lumot qatori. */
const info = (ic: string, label: string, sub: string) => h('div', {className: 'tz-row'}, h('span', {className: 'tz-ic tz-soft'}, icon(ic)), h('div', {className: 'tz-tx'}, label, h('div', {className: 'tz-sub'}, sub)));

// ---------------------------------------------------------------- hikoyalar
async function downloadStory(peerId: number, story: any, name: string) {
  const media = story?.media;
  let blob: Blob | undefined, ext = 'jpg';
  if(media?._ === 'messageMediaPhoto' && media.photo) {
    blob = await (appDownloadManager as any).downloadMedia({media: media.photo, thumb: choosePhotoSize(media.photo, 2560, 2560)});
  } else if(media?._ === 'messageMediaDocument' && media.document) {
    blob = await (appDownloadManager as any).downloadMedia({media: media.document});
    ext = 'mp4';
  }
  if(!blob) throw new Error('no_media');
  const a = h('a', {href: URL.createObjectURL(blob), download: `toza-hikoya-${name}-${story.id}.${ext}`});
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 20000);
}

export function openTozaSettings() {
  ensureStyle();
  const back = h('div', {className: 'tz-back'});
  const panel = h('div', {className: 'tz-pop'});
  back.append(panel);
  const close = () => back.remove();
  back.addEventListener('mousedown', (e) => { if(e.target === back) close(); });
  document.body.append(back);

  const title = (t: string) => h('div', {className: 'tz-head', style: 'display:flex;align-items:center;justify-content:space-between;'}, h('b', {}, t), h('button', {className: 'tz-x', onclick: close}, '✕'));
  const note = (t: string, color = '') => h('div', {style: 'margin:8px 0;opacity:.85;' + (color ? `color:${color};opacity:1;` : '')}, t);
  const row = (...k: (Node | string)[]) => h('div', {style: 'display:flex;gap:8px;flex-wrap:wrap;margin:10px 0;'}, ...k);
  const btn = (t: string, fn: (b: HTMLButtonElement) => any, main = false) => {
    const b = h('button', {className: main ? 'tz-main' : ''}, t) as HTMLButtonElement;
    b.onclick = async() => { b.disabled = true; try { await fn(b); } finally { b.disabled = false; } };
    return b;
  };
  const sec = (head: string, ...k: Node[]) => h('div', {className: 'tz-sec'}, h('b', {}, head), ...k);
  const show = (...nodes: Node[]) => { panel.replaceChildren(...nodes); panel.scrollTop = 0; };
  const sub = (t: string, ...k: Node[]) => show(title(t), ...k, row(btn('Orqaga', () => main())));

  const flag = (k: keyof TozaFlags, ic: string, label: string, subText: string) => check(label, subText, () => getFlags()[k], async(v) => { await setFlags({[k]: v}); updateReadButton(); window.dispatchEvent(new Event(FLAGS_EVENT)); }, ic);

  function main() {
    const ghostRows = [
      flag('noRead', 'read', 'Yashirin o\'qish', '«O\'qildi» va «tinglandi» yuborilmaydi.'),
      flag('noStoryView', 'story', 'Yashirin hikoya', 'Hikoyani bildirmay ko\'rasiz.'),
      flag('noOnline', 'ghost', 'Offlayn ko\'rinish', 'Toza ochiq bo\'lsa ham «onlayn» bo\'lmaysiz.'),
      flag('noTyping', 'typing', '«Yozmoqda...» yashirish', 'Yozayotganingiz ko\'rinmaydi.')
    ];
    const repaint = () => ghostRows.forEach((r: any) => r.tzPaint?.());
    window.addEventListener(FLAGS_EVENT, repaint);
    const closeObs = new MutationObserver(() => { if(!back.isConnected) { window.removeEventListener(FLAGS_EVENT, repaint); closeObs.disconnect(); } });
    closeObs.observe(document.body, {childList: true});
    const kwOn = keywordsOn(), kwN = parseKeywords(keywordsRaw()).length;
    show(
      title('Toza sozlamalari'),
      sec('Toza Premium', nav('spark', 'Toza Premium', bizState.paid ? 'Yoqilgan · Toza yopiq bo\'lsa ham ishlaydi' : 'Toza yopiq bo\'lsa ham ishlashi uchun · ' + (isPlayApp() ? 'Google Play obunasi' : 'Sharpa botida'), () => { close(); import('./ui').then((m) => m.openTozaBackup()); })),
      ...(isStrict() ? [] : [sec('Ko\'rinmas rejim', ...ghostRows, h('div', {className: 'tz-hint'}, 'Dastlabki uchtasi bosh ekranda ham bor. Telefondagi Telegram ochiq bo\'lsa, u o\'zi «onlayn» va «o\'qildi» yuboradi.'))]),
      sec('Xavfsizlik',
        check('APK va dasturlardan himoya', 'APK, EXE kabi fayllar o\'zi yuklanmaydi va ochilmaydi. Bosganingizda ogohlantiradi: «Xavfli bo\'lishi mumkin, ishonchingiz komil bo\'lsa o\'rnating».', () => featureOn('fileguard'), (v) => setFeature('fileguard', v), 'shield'),
        check('Xavfli havolalardan himoya', 'Soxta (fishing) saytlar bloklanadi, ochib bo\'lmaydi. Qisqartirilgan, yashirin va shubhali havolalar ochilishidan oldin ogohlantiradi.', () => featureOn('linkguard'), (v) => setFeature('linkguard', v), 'link')),
      sec('Saqlash',
        check('O\'chirilgan va tahrirlangan xabarlar', 'Bepul. Shaxsiy chatlarda boshqalar o\'chirgan xabar o\'z joyida qoladi, tahrirlanganining eski matni ostida ko\'rinadi.', watching, setWatching, 'trash'),
        nav('chat', 'O\'chirilgan xabarlar ro\'yxati', '', () => { close(); import('./ui').then((m) => m.openTozaBackup()); }),
        ...(isStrict() ? [] : [check('Bir martalik media', 'Ko\'rilgach yo\'qoladigan rasm/video shu qurilmada saqlanadi.', saveOnceOn, setSaveOnce, 'timer'),
          nav('gallery', 'Saqlangan bir martalik media', '', () => viewOnce())]),
        nav('download', 'Hikoyalarni yuklab olish', 'Rasm yoki video qilib saqlash', () => viewStories())),
      sec('Vositalar',
        nav('news', 'Yangiliklar', 'Kanallar postlari bitta lentada va «Siz uchun» tavsiyalari', () => { close(); import('./feed').then((m) => m.openFeed()); }),
        nav('contacts', 'Kontaktlarni tozalash', 'Uzoq kirmagan, o\'chirilgan akkaunt, chat yo\'q…', () => { close(); import('./contacts').then((m) => m.openContactsCleaner(() => openTozaSettings())); }),
        nav('users', 'Kanal va guruhlarni tozalash', 'Uzoq ochilmagan, o\'qilmagan, jim qolgan…', () => { close(); import('./chats-clean').then((m) => m.openChatsCleaner(() => openTozaSettings())); })),
      sec('Ko\'rish',
        nav('eye', 'Ko\'z asrash', eyeSummary(), () => viewEyeCare()),
        nav('play', 'Video pleyer', 'Imo-ishoralar, yorqinlik, davom ettirish', () => viewPlayer()),
        nav('palette', 'Premium dizayn', dsSummary(), () => viewDs()),
        nav('spark', 'Animatsiyalar', animSummary(), () => viewAnim()),
        nav('spark', 'Tozachi', 'Jonli hamroh: ko\'rinishi, xarakteri, sinxronizatsiya', () => { import('./mascot-ui').then((m) => sub('Tozachi', m.mascotSettingsView())); }),
        nav('palette', 'Profil dizayni', 'Ism rangi va profil rangi', () => viewDesign())),
      sec('Aloqa va qo\'ng\'iroqlar',
        nav('shield', 'Toza ko\'prigi (proksi)', ({auto: 'Avtomatik', bridge: 'Doim yoqilgan', direct: 'O\'chiq'} as Record<string, string>)[netMode()] + ' · hozir: ' + routeLabel(), () => viewNet()),
        check('Video sifatini o\'zi pasaytirish', 'Aloqa zaiflashsa videongiz o\'lchami va tezligi kamayadi, shunda qotish kamayadi.', () => featureOn('calladapt'), (v) => setFeature('calladapt', v), 'tune'),
        check('Video qotsa ovozga o\'tish', 'Aloqa juda zaif bo\'lsa yoki video qotib qolsa kamerangiz o\'chadi, qo\'ng\'iroq uzilmaydi. Aloqa tiklansa qaytarishni taklif qiladi.', () => featureOn('callaudio'), (v) => setFeature('callaudio', v), 'phone'),
        check('Aloqa sifati ko\'rsatkichi', 'Qo\'ng\'iroq oynasida: «Aloqa: Yaxshi · 80 ms».', () => featureOn('callinfo'), (v) => setFeature('callinfo', v), 'signal'),
        nav('download', 'Sekin internet rejimi', slowOn() ? 'Yoqilgan' : slowAuto() ? 'Internet sekinlashsa o\'zi yoqiladi' : 'O\'chiq', () => viewSlow())),
      sec('Ilova va akkauntlar',
        nav('install', 'Ilova sifatida o\'rnatish', ({installed: 'O\'rnatilgan', prompt: 'Telefonda alohida ikonka', ios: 'Safari: Ulashish → Bosh ekranga', frame: 'Brauzerda ochib o\'rnatiladi', manual: 'Telefonda alohida ikonka'} as Record<string, string>)[installState()], () => viewInstall()),
        nav('users', 'Akkauntlar', 'Tez almashtirish va har biriga bildirishnoma', () => viewAccounts()),
        nav('save', 'Sozlamalar zaxira nusxasi', 'Faylga saqlash va boshqa qurilmada tiklash', () => viewBackupFile())),
      sec('Qo\'shimchalarni yoqish/o\'chirish',
        check('Pastki panel (telefon)', 'Chatlar · Yangiliklar · Sozlamalar · Profil. «Profil»ni bosib tursangiz — akkauntlar.', () => featureOn('tabbar'), (v) => setFeature('tabbar', v), 'contact'),
        check('Video pleyer qo\'shimchalari', 'O\'chirsangiz Telegram\'ning oddiy pleyeri qoladi.', () => featureOn('player'), (v) => setFeature('player', v), 'play'),
        check('Toifa bo\'yicha belgilash', 'Bosib turib belgilaganda chiqadigan «O\'qilmagan», «Kanallar»… qatori.', () => featureOn('selbar'), (v) => setFeature('selbar', v), 'check'),
        check('Chatlarni tez ochish', 'Ro\'yxatdagi tepadagi chatlar va barmoq tekkan chat oldindan yuklanadi: bosganda darrov ochiladi. Trafik tejash rejimida faqat bosilgan chat.', () => featureOn('fastopen'), (v) => setFeature('fastopen', v), 'flash'),
        check('Bosib turib yozish', 'Telefonda: mikrofonni bosib turing — yoziladi, qo\'yib yuboring — yuboriladi, chapga suring — bekor, tepaga — qulflash. Qisqa bosish: ovoz ↔ dumaloq video.', () => featureOn('holdrec'), (v) => setFeature('holdrec', v), 'mic'),
        check('Dumaloq videoda kamera almashtirish', 'Yozayotganda old/orqa kamera tugmasi.', () => featureOn('roundcam'), (v) => setFeature('roundcam', v), 'flip'),
        h('div', {className: 'tz-hint'}, (isStrict() ? '' : 'Ko\'rinmas rejim, ') + 'Ko\'z asrash va lotin/kirill yuqoridagi o\'z bo\'limlarida o\'chiriladi.')),
      sec('Qulayliklar',
        nav('mic', 'Matnga aylantirish', sttSummary(), () => { close(); import('./stt-ui').then((m) => m.openSttSettings(false, () => openTozaSettings())); }),
        nav('bell', 'Kalit so\'zlar', kwOn ? `Yoqilgan · ${kwN} ta so'z` : 'O\'chiq', () => viewKeywords()),
        nav('abc', 'Lotin ↔ Kirill', scriptSummary(), () => viewTranslit())),
      sec('Telegram\'ning o\'zida',
        info('translate', 'Tarjima', 'Butun chat, Premium\'siz ham: chat menyusi (⋮) → «Tarjima qilish». Bitta xabar: bosib turing → «Tarjima qilish»'),
        info('users', 'Akkauntlar va papkalar', 'Menyu → akkaunt qo\'shish (3 tagacha); Sozlamalar → Chat papkalari'),
        info('palette', 'Ko\'rinish', 'Rang: «Toza profilim». Shrift, fon, tungi rejim: Sozlamalar → Umumiy'))
    );
  }

  async function viewOnce() {
    const list = h('div', {}, 'Yuklanmoqda…');
    sub('Bir martalik media', list);
    if(!watching()) { list.replaceChildren(note('Avval «O\'chirilgan va tahrirlangan» → «Chatda ko\'rsatish»ni yoqing.')); return; }
    const items = await archive.onceMessages();
    list.replaceChildren();
    if(!items.length) { list.append(note('Hozircha yo\'q.')); return; }
    for(const m of items.slice(0, 100)) {
      const file = await archive.mediaOf(m.peerId, m.mid);
      list.append(h('div', {style: 'padding:8px 0;border-bottom:1px solid rgba(127,127,127,.2);'},
        h('div', {className: 'tz-sub'}, `${await peerTitle(m.peerId)} · ${fmtDate(m.date)}`),
        file ? mediaNode(file) : h('div', {className: 'tz-sub'}, 'Fayl saqlanmagan (obuna yo\'q yoki yuklab bo\'lmadi).')));
    }
  }

  async function viewStories() {
    const list = h('div', {}, 'Yuklanmoqda…');
    const msg = h('div');
    sub('Hikoyalar', msg, list);
    const mgr = (rootScope as any).managers;
    try {
      const all = await mgr.appStoriesManager.getAllStories();
      const peers = (all?.peer_stories || []).map((ps: any) => getPeerId(ps.peer)).filter((p: number) => p && p !== Number(rootScope.myId));
      list.replaceChildren();
      if(!peers.length) { list.append(note('Hozir hikoyalar yo\'q.')); return; }
      for(const peerId of peers.slice(0, 60)) {
        const name = await peerTitle(String(peerId));
        list.append(row(btn(name, () => viewPeerStories(peerId, name))));
      }
    } catch(e: any) { list.replaceChildren(note('Hikoyalarni olib bo\'lmadi: ' + (e?.type || e?.message || e), '#d33')); }
  }

  async function viewPeerStories(peerId: number, name: string) {
    const list = h('div', {}, 'Yuklanmoqda…');
    const msg = h('div');
    show(title(name), msg, list, row(btn('Orqaga', () => viewStories())));
    const mgr = (rootScope as any).managers;
    try {
      const ps = await mgr.appStoriesManager.getPeerStories(peerId);
      const ids = (ps?.stories || []).map((s: any) => s.id);
      const stories = ids.length ? await mgr.appStoriesManager.getStoriesById(peerId, ids) : [];
      list.replaceChildren();
      if(!stories.length) { list.append(note('Hikoya yo\'q.')); return; }
      const safe = name.replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 30) || 'hikoya';
      for(const s of stories) {
        if(s?._ !== 'storyItem') continue;
        const kind = s.media?._ === 'messageMediaPhoto' ? 'Rasm' : 'Video';
        list.append(row(h('div', {style: 'flex:1;min-width:140px;'}, `${kind} · ${fmtDate(s.date)}`, s.caption ? h('div', {className: 'tz-sub'}, s.caption.slice(0, 120)) : ''),
          btn('Saqlash', async(b) => { msg.replaceChildren(); try { await downloadStory(peerId, s, safe); b.textContent = '✓'; } catch{ msg.append(note('Yuklab bo\'lmadi.', '#d33')); } }, true)));
      }
    } catch(e: any) { list.replaceChildren(note('Olib bo\'lmadi: ' + (e?.type || e?.message || e), '#d33')); }
  }

  function viewKeywords() {
    const ta = h('textarea', {rows: 5, placeholder: 'Masalan: Avazbek, ish, uchrashuv', style: INPUT + 'resize:vertical;'}) as HTMLTextAreaElement;
    ta.value = keywordsRaw();
    const msg = h('div');
    sub('Kalit so\'zlar',
      h('div', {className: 'tz-sec', style: 'padding-top:4px'}, check('Kalit so\'z chiqsa xabar berish', 'Toza ochiq turganda. Ochiq turgan chat uchun xabar berilmaydi.', keywordsOn, (v) => {
        setKeywordsOn(v);
        if(v && typeof Notification !== 'undefined' && Notification.permission === 'default') Notification.requestPermission().catch((): void => undefined);
      }, 'bell')),
      note('So\'zlarni vergul yoki yangi qator bilan ajrating (50 tagacha). Katta-kichik harf farqi yo\'q, so\'z boshidan qidiriladi: «ish» — «ishlar»ni topadi, «kishi»ni emas.'),
      ta, row(btn('Saqlash', () => { setKeywords(ta.value); msg.replaceChildren(note(`Saqlandi: ${parseKeywords(ta.value).length} ta so'z.`, '#2a9d4b')); }, true)), msg);
  }

  function viewEyeCare() {
    const c = eyeCare();
    const hours = Array.from({length: 24}, (_, i) => i);
    const sel = (get: () => number, set: (v: number) => void) => {
      const x = h('select', {className: 'tz-sel', onchange: () => set(+x.value)}) as HTMLSelectElement;
      hours.forEach((n) => x.append(h('option', {value: String(n)}, `${String(n).padStart(2, '0')}:00`)));
      x.value = String(get());
      return x;
    };
    const st = h('div', {className: 'tz-hint'});
    const paint = () => { const e = eyeCare(); st.textContent = eyeCareActive(e, new Date().getHours()) ? 'Hozir yoqilgan.' : e.mode === 'night' ? `Hozir o'chiq, ${String(e.from).padStart(2, '0')}:00 da yoqiladi.` : 'Hozir o\'chiq.'; };
    const upd = (p: Parameters<typeof setEyeCare>[0]) => { setEyeCare(p); paint(); };
    paint();
    sub('Ko\'z asrash',
      note('Ekranga iliq rang beradi va ko\'k nurni kamaytiradi. Kechqurun ko\'z kamroq charchaydi va uyqu buzilmaydi. Faqat shu qurilmada ishlaydi.'),
      h('div', {className: 'tz-sec'}, h('b', {}, 'Rejim'),
        choice<string>([['off', 'O\'chiq'], ['on', 'Doim'], ['night', 'Kechqurun']], () => eyeCare().mode, (v) => upd({mode: v as any})),
        h('div', {className: 'tz-row'}, h('span', {className: 'tz-ic'}, icon('moon')), h('div', {className: 'tz-tx'}, 'Kechqurun rejimi vaqti',
          h('div', {className: 'tz-sub', style: 'display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:6px'}, sel(() => c.from, (v) => upd({from: v})), 'dan', sel(() => c.to, (v) => upd({to: v})), 'gacha'))), st),
      h('div', {className: 'tz-sec'}, h('b', {}, 'Iliqlik'),
        choice<number>([[1, 'Yengil'], [2, 'O\'rta'], [3, 'Kuchli']], () => eyeCare().warm, (v) => upd({warm: v as any}))),
      h('div', {className: 'tz-sec'}, h('b', {}, 'Xiralashtirish'),
        choice<number>([[0, 'Yo\'q'], [1, 'Oz'], [2, 'O\'rta'], [3, 'Ko\'p']], () => eyeCare().dim, (v) => upd({dim: v as any})),
        h('div', {className: 'tz-hint'}, 'Telefon yorqinligi eng pastda bo\'lsa ham ekran ko\'zni qamashtirsa foydali.')));
  }

  async function viewDesign() {
    const box = h('div', {}, 'Yuklanmoqda…');
    sub('Profil dizayni', box);
    try { box.replaceChildren(await profileDesignView(note)); } catch(e: any) { box.replaceChildren(note('Ochib bo\'lmadi: ' + (e?.type || e?.message || e), '#d33')); }
  }

  function viewDs() {
    const set = (p: Partial<DsPrefs>) => { setDsPrefs(p); reason.textContent = tierReason(); };
    const reason = h('div', {className: 'tz-hint'}, tierReason());
    const ok = h('button', {className: 'tz-main', type: 'button', onclick: () => feedback(ok, true)}, 'Muvaffaqiyat');
    const bad = h('button', {type: 'button', onclick: () => feedback(bad, false)}, 'Xato');
    const skel = h('div', {style: 'display:flex;gap:10px;align-items:center;margin:10px 0 4px'},
      h('div', {className: 'tz-skel', style: 'width:40px;height:40px;border-radius:50%;flex:none'}),
      h('div', {style: 'flex:1;display:flex;flex-direction:column;gap:6px'}, h('div', {className: 'tz-skel', style: 'width:60%'}), h('div', {className: 'tz-skel', style: 'width:85%'})));
    sub('Premium dizayn',
      check('Premium dizayn', 'iOS uslubidagi ranglar, Inter/SF shrift, shisha panellar va yagona animatsiya tizimi. O\'chirsangiz Telegram\'ning asl ko\'rinishi qaytadi.', () => dsPrefs().on, (v) => set({on: v}), 'palette'),
      h('div', {className: 'tz-sec'}, h('b', {}, 'Aksent rang'),
        choice<DsPrefs['accent']>([['ios', 'iOS ko\'k'], ['theme', 'Mavzu rangi']], () => dsPrefs().accent, (v) => set({accent: v})),
        check('Yumshoq fon ranglari', 'Kunduzi yumshoq kulrang, tunda sof qora emas, chuqur grafit. O\'zingiz rangli mavzu tanlagan bo\'lsangiz, uning foni saqlanadi.', () => dsPrefs().surfaces, (v) => set({surfaces: v}), 'moon')),
      h('div', {className: 'tz-sec'}, h('b', {}, 'Shisha effekti (blur)'),
        choice<DsPrefs['glass']>([['auto', 'Avto'], ['on', 'Yoqilgan'], ['off', 'O\'chiq']], () => dsPrefs().glass, (v) => set({glass: v})),
        h('b', {}, 'Animatsiya kuchi'),
        choice<DsPrefs['motion']>([['auto', 'Avto'], ['full', 'To\'liq'], ['lite', 'Yengil']], () => dsPrefs().motion, (v) => set({motion: v})),
        reason,
        h('div', {className: 'tz-hint'}, 'Telefonda «Harakatni kamaytirish» yoqilgan bo\'lsa animatsiyalar o\'zi o\'chadi.')),
      h('div', {className: 'tz-sec'}, h('b', {}, 'Imo-ishora va javob'),
        check('Tebranish', 'Kalit, tugma, menyu va xabar yuborishda yengil tebranish (Android; iPhone\'da iOS 18+).', () => dsPrefs().haptics, (v) => set({haptics: v}), 'phone'),
        check('Tortib yangilash', 'Chatlar ro\'yxati tepasida pastga torting.', () => dsPrefs().ptr, (v) => set({ptr: v}), 'arrowDown'),
        check('Ulanish holati tepada', 'Ulanish uzilganda yoki yangilanayotganda ekran tepasida kichik panel.', () => dsPrefs().island, (v) => set({island: v}), 'signal'),
        h('b', {}, 'Chatni chapga surish: Arxiv / O\'chirish'),
        choice<DsPrefs['swipe']>([['auto', 'Avto'], ['on', 'Doim'], ['off', 'O\'chiq']], () => dsPrefs().swipe, (v) => set({swipe: v})),
        h('div', {className: 'tz-hint'}, 'Avto: papkalar bo\'lmasa ishlaydi (papkalar bo\'lsa surish papkani almashtiradi). Oxirigacha surilsa darrov arxivlanadi.')),
      h('div', {className: 'tz-sec'}, h('b', {}, 'Namuna'), skel, row(ok, bad)));
  }

  function viewAnim() {
    const demo = h('div', {className: 'tz-an-demo'});
    const play = () => {
      demo.replaceChildren();
      ['Salom!', 'Animatsiya shunday ko\'rinadi'].forEach((t, i) => {
        const b = h('div', {className: 'bubble'}, h('div', {className: 'bubble-content-wrapper'}, t));
        demo.append(b);
        setTimeout(() => previewAnim(b), 60 + i * 140);
      });
    };
    const set = (p: Partial<AnimPrefs>) => { setAnimPrefs(p); play(); };
    const part = (k: 'msg' | 'btn' | 'list' | 'pop' | 'rec', ic: string, label: string, s: string) => check(label, s, () => animPrefs()[k], (v) => set({[k]: v}), ic);
    sub('Animatsiyalar',
      check('Animatsiyalar', 'Yengil jonlantirish. Telegram\'da «Animatsiyalar» o\'chiq bo\'lsa yoki telefonda «harakatni kamaytirish» yoqilgan bo\'lsa ishlamaydi.', () => animPrefs().on, (v) => set({on: v}), 'spark'),
      h('div', {className: 'tz-sec'}, h('b', {}, 'Uslub'),
        choice<AnimStyle>([['soft', 'Yumshoq'], ['pop', 'Sakrash'], ['slide', 'Surilish']], () => animPrefs().style, (v) => set({style: v})),
        h('b', {}, 'Tezlik'),
        choice<AnimSpeed>([['slow', 'Sekin'], ['normal', 'O\'rtacha'], ['fast', 'Tez']], () => animPrefs().speed, (v) => set({speed: v})),
        demo,
        row(btn('Yana ko\'rsatish', () => play()))),
      h('div', {className: 'tz-sec'}, h('b', {}, 'Qayerda'),
        part('msg', 'chat', 'Yangi xabar', 'Kelgan xabar chatda jonlanib chiqadi.'),
        part('btn', 'tune', 'Tugmalar', 'Bosganda tugma biroz kichrayadi, kalitlar sakrab o\'tadi.'),
        part('list', 'users', 'Chatlar ro\'yxati', 'Chatni bosganda yengil bosilish effekti.'),
        part('pop', 'spark', 'Toza oynalari', 'Sozlamalar, yangilanish xabari va belgilash qatori chiqishi.'),
        part('rec', 'mic', 'Ovoz yozish', 'Ovozli xabar yozayotganda mikrofon atrofida ovozingizga qarab to\'lqinlanadigan doiralar.'))
    );
    play();
  }

  function viewPlayer() {
    const p = (k: 'gestures' | 'resume' | 'wheel', ic: string, label: string, s: string) => check(label, s, () => playerPrefs()[k], (v) => setPlayerPrefs({[k]: v}), ic);
    sub('Video pleyer',
      note('Telegram\'dagi videoni ochganingizda ishlaydi. Pastki paneldagi ⚙ tugmasi: yorqinlik, takrorlash, ekranga to\'ldirish, kadrni rasm qilib saqlash.'),
      h('div', {className: 'tz-sec'}, h('b', {}, 'Boshqaruv'),
        p('gestures', 'expand', 'Imo-ishoralar', 'Ikki marta tegish: ortga/oldinga. To\'liq ekranda surish: chapda yorqinlik, o\'ngda ovoz, yonga vaqt.'),
        p('wheel', 'volume', 'G\'ildirak bilan ovoz', 'Sichqoncha g\'ildiragi ovozni, Shift bilan yorqinlikni o\'zgartiradi.'),
        p('resume', 'play', 'To\'xtagan joyidan davom ettirish', '1,5 daqiqadan uzun videolar uchun.')),
      h('div', {className: 'tz-sec'}, h('b', {}, 'Ikki marta tegib siljitish'),
        choice<number>([[5, '5 soniya'], [10, '10 soniya'], [15, '15 soniya']], () => playerPrefs().seek, (v) => setPlayerPrefs({seek: v as any}))),
      h('div', {className: 'tz-sec'}, h('b', {}, 'Klaviatura'),
        info('abc', 'J / L', 'Ortga / oldinga'), info('volume', '↑ / ↓', 'Ovoz'), info('sun', 'B / Shift+B', 'Yorqinlik'),
        h('div', {className: 'tz-hint'}, 'Telegram\'ning o\'zida: Probel to\'xtatish, F to\'liq ekran, M ovozsiz, Alt + / − tezlik, bosib turish 2× tezlik.')));
  }

  function viewTranslit() {
    const ta = h('textarea', {rows: 6, placeholder: 'Matnni shu yerga yozing yoki qo\'ying', style: INPUT + 'resize:vertical;'}) as HTMLTextAreaElement;
    const msg = h('div');
    const conv = (fn: (s: string) => string) => { ta.value = fn(ta.value); };
    sub('Lotin ↔ Kirill',
      h('div', {className: 'tz-sec'}, h('b', {}, 'Chatdagi xabarlar'),
        seg(showScript, setShowScript), h('div', {className: 'tz-hint'}, 'O\'zbekcha xabarlar tanlangan yozuvda ko\'rinadi. Ruscha va inglizcha xabarlar o\'zgarmaydi. Asl matn saqlanadi.')),
      h('div', {className: 'tz-sec'}, h('b', {}, 'Men yuboradigan xabarlar'),
        seg(sendScript, setSendScript), h('div', {className: 'tz-hint'}, 'Yuborish bosilganda o\'zbekcha matn o\'zi o\'giriladi. Havola, emoji yoki formatlash bo\'lsa tegilmaydi. Qo\'lda: Alt+K kirillga, Alt+L lotinga.')),
      h('b', {}, 'O\'girgich'), ta,
      row(btn('Kirillga', () => conv(latinToCyrillic), true), btn('Lotinga', () => conv(cyrillicToLatin)),
        btn('Nusxalash', async(b) => { await navigator.clipboard?.writeText(ta.value); b.textContent = 'Nusxalandi'; setTimeout(() => (b.textContent = 'Nusxalash'), 1500); })),
      row(btn('Yozish maydonidagi matnni o\'girish', () => { msg.replaceChildren(note(convertComposer() ? 'O\'girildi.' : 'Avval chatni oching va matn yozing.', '')); })), msg);
  }

  function viewNet() {
    const res = h('div', {className: 'tz-hint'});
    const t = turnConf();
    const url = h('input', {placeholder: 'turns:server.uz:443?transport=tcp', value: t.url, style: 'width:100%;box-sizing:border-box;margin:4px 0;'}) as HTMLInputElement;
    const user = h('input', {placeholder: 'Login', value: t.user, style: 'width:100%;box-sizing:border-box;margin:4px 0;'}) as HTMLInputElement;
    const pass = h('input', {placeholder: 'Parol', type: 'password', value: t.pass, style: 'width:100%;box-sizing:border-box;margin:4px 0;'}) as HTMLInputElement;
    const msg = h('div');
    const ms = (v: number) => v < 0 ? 'ulanib bo\'lmadi' : `${v} ms`;
    const relayName = (u: string) => u === '1' ? 'Toza serveri' : u.replace('wss://', '');
    sub('Toza ko\'prigi',
      note('Telegram to\'silgan yoki sekinlashtirilgan tarmoqda (masalan, Rossiyada) Toza Telegram\'ga o\'z serveri orqali ulanadi: VPN ham, proksi sozlash ham kerak emas. Xabarlar shifrlangan holda o\'tadi, server ularni o\'qiy olmaydi.'),
      h('div', {className: 'tz-sec'},
        h('b', {}, 'Ulanish'),
        choice<string>([['auto', 'Avtomatik'], ['bridge', 'Doim ko\'prik'], ['direct', 'O\'chiq']], netMode, (v) => { res.textContent = 'Tekshirilmoqda, sahifa qayta yuklanishi mumkin…'; setNetMode(v as any); }),
        h('div', {className: 'tz-hint'}, 'Avtomatik (tavsiya): Telegram to\'g\'ridan ochilmasa yoki telefon soati Rossiya vaqtida bo\'lsa, Toza o\'zi eng tez ko\'prikni tanlaydi; Telegram ochiq bo\'lsa to\'g\'ridan ulanadi. Hozir: ' + routeLabel(currentRoute()) + '.'),
        row(btn('Aloqani tekshirish', async() => {
          res.textContent = 'Tekshirilmoqda…';
          const r = await probeAll();
          res.textContent = [`To'g'ridan: ${ms(r.direct)}`, ...r.relays.map((x) => `${relayName(x.url)}: ${ms(x.ms)}`)].join(' · ');
        })), res),
      h('div', {className: 'tz-sec'}, h('b', {}, 'Qo\'ng\'iroqlar haqida'),
        h('div', {className: 'tz-hint'}, 'Ko\'prik xabarlar, rasm va fayllar uchun. Qo\'ng\'iroq ovozi va videosi Telegram\'ning qo\'ng\'iroq serverlari orqali to\'g\'ridan boradi. Suhbatdosh Rossiyada oddiy Telegram\'dan foydalansa, uning tomonidagi cheklovni hech qaysi dastur tuzata olmaydi: «Video sifatini o\'zi pasaytirish» va «Video qotsa ovozga o\'tish» qotishni kamaytiradi. Suhbatdosh ham Toza\'dan foydalansa, yaxshiroq bo\'ladi.')),
      h('div', {className: 'tz-sec'}, h('b', {}, 'Kengaytirilgan: o\'z qo\'ng\'iroq serveringiz (TURN)'),
        h('div', {className: 'tz-hint'}, 'Chet elda o\'z TURN serveringiz bo\'lsa, qo\'ng\'iroq Telegram serverlariga qo\'shimcha ravishda u orqali ham ulanishi mumkin. Bilmasangiz, bo\'sh qoldiring.'),
        url, user, pass,
        row(btn('Saqlash', () => {
          if(url.value.trim() && !validTurnUrl(url.value)) { msg.replaceChildren(note('Manzil turn: yoki turns: bilan boshlanishi kerak.', '#d33')); return; }
          setTurnConf({url: url.value.trim(), user: user.value.trim(), pass: pass.value});
          msg.replaceChildren(note(url.value.trim() ? 'Saqlandi: keyingi qo\'ng\'iroqdan ishlaydi.' : 'O\'chirildi.', '#2a9d4b'));
        }, true)), msg));
  }

  function viewSlow() {
    sub('Sekin internet rejimi',
      note('Rasm, video va fayllar o\'zi yuklanmaydi (bosganda yuklanadi), stiker va animatsiyalar to\'xtaydi. Chatlar tezroq ochiladi, internet kam sarflanadi. O\'chirganda oldingi sozlamalaringiz qaytadi.'),
      h('div', {className: 'tz-sec'},
        check('Sekin internet rejimi', '', slowOn, (v) => setSlow(v), 'download'),
        check('Internet sekinlashsa o\'zi yoqish', 'Telefon «internet sekin» yoki «trafikni tejash» desa yoqiladi, tezlashsa o\'zi o\'chadi.', slowAuto, setSlowAuto, 'signal')));
  }

  function viewInstall() {
    const st = installState();
    const box = h('div', {className: 'tz-sec'});
    if(st === 'installed') box.append(note('Toza ilova sifatida o\'rnatilgan.', '#2a9d4b'));
    else if(st === 'prompt') box.append(note('Telefon yoki kompyuterda alohida ikonka bilan, brauzer panelisiz ochiladi. Bildirishnomalar ham keladi.'), row(btn('O\'rnatish', async(b) => { await install(); b.textContent = installState() === 'installed' ? 'O\'rnatildi' : 'O\'rnatish'; }, true)));
    else if(st === 'ios') box.append(note('iPhone/iPad: Safari\'da pastdagi «Ulashish» tugmasi → «Bosh ekranga qo\'shish» → «Qo\'shish». Shundan keyin Toza alohida ilova bo\'lib ochiladi.'));
    else if(st === 'frame') box.append(note('Hozir Toza Sharpa ichida ochilgan. O\'rnatish uchun Toza manzilini Chrome yoki Safari\'da oching va shu yerga qayting.'));
    else box.append(note('Brauzer menyusidan (⋮) «Ilovani o\'rnatish» yoki «Bosh ekranga qo\'shish»ni tanlang.'));
    sub('Ilova sifatida o\'rnatish', box);
  }

  async function viewAccounts() {
    const list = h('div', {className: 'tz-sec'}, 'Yuklanmoqda…');
    sub('Akkauntlar', list,
      h('div', {className: 'tz-sec'}, check('Alt + 1…4 bilan almashtirish', 'Kompyuterda: Alt+1 birinchi akkaunt, Alt+2 ikkinchi va hokazo.', () => featureOn('acckeys'), (v) => setFeature('acckeys', v), 'abc')),
      h('div', {className: 'tz-hint'}, 'Bildirishnomani o\'chirsangiz, o\'sha akkauntdan Toza ochiq paytda xabar chiqmaydi. Akkaunt qo\'shish: chap menyu yoki «Profil»ni bosib turing.'));
    try {
      const accs = await accounts();
      list.replaceChildren();
      for(const a of accs) {
        list.append(check(a.name + (a.cur ? ' (hozirgi)' : ''), 'Bildirishnomalar', () => !accMuted(a.n), (v) => setAccMuted(a.n, !v), 'bell'));
        if(!a.cur) list.append(row(btn(`${a.name}ga o'tish`, () => { close(); switchTo(a.n); }, true)));
      }
    } catch{ list.replaceChildren(note('Akkauntlarni olib bo\'lmadi.', '#d33')); }
  }

  function viewBackupFile() {
    const pass = h('input', {type: 'password', placeholder: 'Parol (ixtiyoriy, tavsiya etiladi)', style: 'width:100%;box-sizing:border-box;margin:4px 0;'}) as HTMLInputElement;
    const msg = h('div');
    const file = h('input', {type: 'file', accept: '.json,application/json', style: 'display:none'}) as HTMLInputElement;
    let pending = '';
    const restore = async(raw: string) => {
      try {
        const keys = await unpackBackup(raw, pass.value);
        for(const k of Object.keys(localStorage)) if(backupKey(k)) localStorage.removeItem(k);
        for(const [k, v] of Object.entries(keys)) localStorage.setItem(k, v);
        msg.replaceChildren(note(`Tiklandi: ${Object.keys(keys).length} ta sozlama. Sahifa qayta yuklanadi…`, '#2a9d4b'));
        setTimeout(() => location.reload(), 1200);
      } catch(e: any) {
        if(e instanceof BackupError && e.message === 'pass') { pending = raw; msg.replaceChildren(note(pass.value ? 'Parol noto\'g\'ri.' : 'Bu fayl parol bilan saqlangan: parolni yozib, «Fayldan tiklash»ni yana bosing.', '#d33')); } else msg.replaceChildren(note('Bu Toza zaxira fayli emas.', '#d33'));
      }
    };
    file.onchange = async() => { const f = file.files?.[0]; file.value = ''; if(f) await restore(await f.text()); };
    sub('Sozlamalar zaxira nusxasi',
      note('Toza sozlamalari, shablonlar, maxfiy chatlar ro\'yxati, kalit so\'zlar va boshqalar bitta faylga saqlanadi. Boshqa qurilmada shu fayldan tiklang. Telegram parolingiz, sessiya va zaxira kodi faylga kirmaydi.'),
      h('div', {className: 'tz-sec'}, h('b', {}, 'Parol'), pass, h('div', {className: 'tz-hint'}, 'Parol bilan fayl shifrlanadi: fayl begona qo\'lga tushsa ham ochilmaydi. Parolni unutsangiz fayl tiklanmaydi.')),
      row(btn('Faylga saqlash', async() => {
        const keys: Record<string, string> = {};
        for(const k of Object.keys(localStorage)) { const v = localStorage.getItem(k); if(v !== null) keys[k] = v; }
        const f = await packBackup(keys, pass.value);
        const a = h('a', {href: URL.createObjectURL(new Blob([JSON.stringify(f)], {type: 'application/json'})), download: `toza-sozlamalar-${new Date().toISOString().slice(0, 10)}.json`});
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 20000);
        msg.replaceChildren(note(`Saqlandi${pass.value ? ' (parol bilan)' : ''}.`, '#2a9d4b'));
      }, true), btn('Fayldan tiklash', () => { if(pending && pass.value) { const r = pending; pending = ''; return restore(r); } file.click(); })), file, msg);
  }

  main();
}
