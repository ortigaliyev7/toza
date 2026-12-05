// «Tezlik va qulaylik» sozlamalari (Toza sozlamalari ichida): tez ochilish, sust internet, batareya tejash, bir qo'lda,
// mavzu yaratuvchi, chat foni, bosh ekran vidjeti, tebranish. Oyna yordamchilari (check, choice, nav...) settings.ts dan keladi.
import {hotReloadGuard} from '@lib/solidjs/hotReloadGuardProvider';
import {dsPrefs, haptic, setDsPrefs} from './ds';
import {featureOn, setFeature} from './features';
import {setSlow, setSlowAuto, slowAuto, slowOn} from './net';
import {peerTitle} from './hooks';
import {isPlayApp} from './play';
import {LIVE_BGS, extractPalette, pickAccent, readableAccent} from './qulay-core';
import type {HapticLevel, Hand, LiveBgId, SaverMode} from './qulay-core';
import {applySaver, batteryInfo, qulayPrefs, reach, saverActive, setQulayPrefs} from './qulay';
import {bgImage, bgLayer, bgPrefs, setBgImage, setBgPrefs, setPeerBg} from './livebg';

export type Kit = {
  h: <K extends keyof HTMLElementTagNameMap>(tag: K, props?: Record<string, any>, ...kids: (Node | string)[]) => HTMLElementTagNameMap[K];
  sub: (t: string, ...k: Node[]) => void;
  note: (t: string, color?: string) => HTMLElement;
  row: (...k: (Node | string)[]) => HTMLElement;
  btn: (t: string, fn: (b: HTMLButtonElement) => any, main?: boolean) => HTMLButtonElement;
  check: (label: string, sub: string, get: () => boolean, set: (v: boolean) => any, ic?: string) => HTMLElement;
  choice: <T extends string | number>(opts: [T, string][], get: () => T, set: (v: T) => void) => HTMLElement;
  nav: (ic: string, label: string, sub: string, fn: () => any, soft?: boolean) => HTMLElement;
  sec: (head: string, ...k: Node[]) => HTMLElement;
};

const g = () => hotReloadGuard as any;
const openPeer = (): number | undefined => { const c = g().appImManager?.chat; return c?.peerId ? Number(c.peerId) : undefined; };

export const saverSummary = () => {
  const p = qulayPrefs().saver;
  return saverActive() ? 'Hozir yoqilgan' : p.mode === 'off' ? 'O\'chiq' : p.mode === 'on' ? 'Doim yoqilgan' : `Batareya ${p.at}% dan kam bo'lsa`;
};
export const bgSummary = () => {
  const p = bgPrefs(), n = Object.keys(p.peers).length;
  return (LIVE_BGS.find((b) => b.id === p.def)?.name || 'Odatiy') + (n ? ` · ${n} ta chatga alohida` : '');
};

/** «Tezlik va qulaylik» bo'limi qatorlari (asosiy sozlamalar oynasida). */
export function qulayRows(k: Kit): HTMLElement[] {
  const v = views(k);
  const hl = dsPrefs().haptics ? (['', 'Yengil', 'O\'rta', 'Kuchli'][dsPrefs().hapLevel ?? 2]) : 'O\'chiq';
  return [
    k.nav('flash', 'Tez ochilish', qulayPrefs().snap ? 'Oxirgi chatlar darrov ko\'rinadi' : 'O\'chiq', v.fast),
    k.nav('download', 'Sust internet', slowOn() ? 'Yoqilgan' : slowAuto() ? 'Internet sekinlashsa o\'zi yoqiladi' : 'O\'chiq', v.slow),
    k.nav('sun', 'Batareya tejash', saverSummary(), v.saver),
    k.nav('expand', 'Bir qo\'lda ishlatish', qulayPrefs().onehand.on ? (qulayPrefs().onehand.hand === 'left' ? 'Yoqilgan · chap qo\'l' : 'Yoqilgan · o\'ng qo\'l') : 'O\'chiq', v.onehand),
    k.nav('palette', 'Mavzu yaratuvchi', dsPrefs().accent === 'custom' ? 'Shaxsiy mavzu qo\'llangan' : 'Rasmingizdan ranglar oling', v.theme),
    k.nav('gallery', 'Chat foni', bgSummary(), v.bg),
    k.nav('install', 'Bosh ekran vidjeti', 'Android: muhim chatlar va yangi xabarlar', v.widget),
    k.nav('phone', 'Tebranish', hl, v.haptic)
  ];
}

function views(k: Kit) {
  const {h, sub, note, row, btn, check, choice, sec} = k;
  const hint = (t: string) => h('div', {className: 'tz-hint'}, t);

  function fast() {
    sub('Tez ochilish',
      note('Toza ochilishi bilan oxirgi ko\'rgan chatlar ro\'yxatingiz darrov chiqadi, ilova to\'liq yuklanguncha kutmaysiz. Nusxada faqat chat nomi, oxirgi xabar qatori va vaqt bor, u faqat shu qurilmada saqlanadi.'),
      sec('',
        check('Oxirgi chatlarni darrov ko\'rsatish', 'Ro\'yxatdagi chatni bossangiz, ilova tayyor bo\'lishi bilan o\'sha chat ochiladi. PIN qulf yoqilgan bo\'lsa nusxa saqlanmaydi.', () => qulayPrefs().snap, (v) => setQulayPrefs({snap: v}), 'flash'),
        check('Chatlarni oldindan yuklash', 'Tepadagi chatlar va barmoq tekkan chat oldindan yuklanadi: bosganda darrov ochiladi.', () => featureOn('fastopen'), (v) => setFeature('fastopen', v), 'chat')));
  }

  function slow() {
    sub('Sust internet',
      note('Internet sekin bo\'lganda: rasm, video va fayllar o\'zi yuklanmaydi, avval kichik xira nusxasi ko\'rinadi (bosganda to\'liq yuklanadi). Stiker va animatsiyalar to\'xtaydi. O\'chirganda oldingi sozlamalaringiz qaytadi.'),
      sec('',
        check('Sust internet rejimi', '', slowOn, (v) => setSlow(v), 'download'),
        check('Internet sekinlashsa o\'zi yoqish', 'Telefon «internet sekin» yoki «trafikni tejash» desa yoqiladi, tezlashsa o\'zi o\'chadi.', slowAuto, setSlowAuto, 'signal')),
      sec('Yuborish',
        check('Yuborish navbati', 'Internet yo\'q paytda yozgan xabarlaringiz navbatda turadi, tepadagi panelda «navbatda 3 ta xabar» ko\'rinadi. Internet kelishi bilan o\'zi yuboriladi, yuborilganda yengil tebranadi.', () => qulayPrefs().outbox, (v) => setQulayPrefs({outbox: v}), 'timer'),
        check('Rasmni kichraytirib yuborish', 'Sust internet rejimida «Rasm yoki video» orqali yuborilgan katta rasm 1600 px gacha kichraytiriladi (telefon rasmi 5 MB → ~300 KB). «Fayl» sifatida yuborilsa asl holicha ketadi.', () => qulayPrefs().shrink, (v) => setQulayPrefs({shrink: v}), 'gallery')),
      hint('Navbatdagi xabarlar Toza ochiq turganda yuboriladi. Ilovani yopsangiz, yuborilmaganlari qayta ochganda Telegram\'ning o\'zi kabi qayta yuboriladi yoki xato belgisi chiqadi.'));
  }

  function saver() {
    const st = hint('');
    const paint = () => {
      const b = batteryInfo();
      st.textContent = (b && typeof b.level === 'number' ? `Batareya: ${Math.round(b.level * 100)}%${b.charging ? ', zaryadlanmoqda' : ''}. ` : 'Bu brauzer batareya darajasini bermaydi (iPhone shunday): «Doim» bilan yoqing. ') + (saverActive() ? 'Tejash hozir yoqilgan.' : 'Tejash hozir o\'chiq.');
    };
    const set = (p: Partial<{mode: SaverMode; at: number}>) => { setQulayPrefs({saver: {...qulayPrefs().saver, ...p}}); applySaver(); setTimeout(paint, 300); };
    paint();
    sub('Batareya tejash',
      note('Quvvat kam qolganda Toza yengillashadi: animatsiya va shisha effektlari soddalashadi, GIF va video o\'zi o\'ynamaydi, reaksiya va stiker effektlari to\'xtaydi, Tozachi qimirlamay turadi, jonli chat foni to\'xtaydi, chatlar oldindan yuklanmaydi. Zaryadlashni boshlasangiz o\'zi o\'chadi.'),
      sec('Rejim', choice<SaverMode>([['auto', 'Avto'], ['on', 'Doim'], ['off', 'O\'chiq']], () => qulayPrefs().saver.mode, (v) => set({mode: v})),
        h('b', {}, 'Avto rejimda qachon yoqilsin'),
        choice<number>([[15, '15%'], [20, '20%'], [30, '30%'], [50, '50%']], () => qulayPrefs().saver.at, (v) => set({at: v})), st));
  }

  function onehand() {
    const p = () => qulayPrefs().onehand;
    sub('Bir qo\'lda ishlatish',
      note('Katta telefonda bir qo\'lda qulay bo\'lishi uchun: pastda qidiruv tugmasi paydo bo\'ladi, yangi xabar tugmasi tanlangan qo\'lingiz tomonida turadi. Tepadagi tugmalarga yetish uchun pastki panel yoki yozish maydonida barmoqni pastga suring: ekran pastga tushadi, biror narsani bosgach o\'zi joyiga qaytadi.'),
      sec('',
        check('Bir qo\'l rejimi', 'Faqat telefonda (tor ekranda) ishlaydi.', () => p().on, (v) => setQulayPrefs({onehand: {...p(), on: v}}), 'expand'),
        h('b', {}, 'Qaysi qo\'lda ushlaysiz'),
        choice<Hand>([['right', 'O\'ng'], ['left', 'Chap']], () => p().hand, (v) => setQulayPrefs({onehand: {...p(), hand: v}})),
        check('Pastga surib tepaga yetish', 'Pastki panel yoki yozish maydonida pastga suring.', () => p().reach, (v) => setQulayPrefs({onehand: {...p(), reach: v}}), 'arrowDown')),
      row(btn('Sinab ko\'rish', () => { setQulayPrefs({onehand: {...p(), on: true}}); reach(true); }, true)));
  }

  function theme() {
    let colors: string[] = [], accent = '', dataUrl = '';
    const night = () => document.documentElement.classList.contains('night');
    const prev = h('div', {style: 'width:100%;height:160px;border-radius:16px;background:var(--secondary-color,#ddd) center/cover;margin:8px 0;position:relative;overflow:hidden'});
    const sw = h('div', {style: 'display:flex;gap:10px;flex-wrap:wrap;margin:10px 0'});
    const msg = h('div');
    let tint = true, asBg = true;
    const sample = h('div', {style: 'display:flex;flex-direction:column;gap:6px;margin:8px 0'});
    const paintSample = () => {
      const a = accent ? readableAccent(accent, night()) : '';
      sample.replaceChildren(
        h('div', {style: `align-self:flex-start;padding:8px 12px;border-radius:16px;background:var(--surface-color,#fff);max-width:70%`}, 'Salom! Yangi mavzu qanday?'),
        h('div', {style: `align-self:flex-end;padding:8px 12px;border-radius:16px;max-width:70%;background:${a ? `color-mix(in srgb,${a} ${night() ? 42 : 20}%,${night() ? '#1E1F22' : '#fff'})` : 'var(--message-out-background-color)'}`}, 'Zo\'r chiqdi 👍'),
        h('div', {style: `align-self:center;padding:10px 18px;border-radius:12px;color:#fff;font-weight:600;background:${a || 'var(--primary-color)'}`}, 'Tugma'));
    };
    const paintSw = () => {
      sw.replaceChildren(...colors.map((c) => {
        const b = h('button', {type: 'button', 'aria-label': c, style: `width:44px;height:44px;border-radius:50%;border:3px solid ${c === accent ? 'var(--primary-text-color,#000)' : 'transparent'};background:${c};cursor:pointer;box-shadow:0 1px 4px rgba(0,0,0,.25)`}) as HTMLButtonElement;
        b.onclick = () => { accent = c; paintSw(); paintSample(); haptic('select'); };
        return b;
      }));
    };
    const load = async(f: Blob) => {
      msg.replaceChildren(note('O\'qilmoqda…'));
      try {
        const bmp = await createImageBitmap(f);
        const big = Math.min(1, 1080 / Math.max(bmp.width, bmp.height));
        const c = document.createElement('canvas'); c.width = Math.round(bmp.width * big); c.height = Math.round(bmp.height * big);
        c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
        dataUrl = c.toDataURL('image/jpeg', 0.78);
        const s = document.createElement('canvas'); s.width = 72; s.height = 72;
        const sx = s.getContext('2d')!; sx.drawImage(bmp, 0, 0, 72, 72);
        colors = extractPalette(sx.getImageData(0, 0, 72, 72).data, 6);
        accent = pickAccent(colors);
        bmp.close?.();
        prev.style.backgroundImage = `url("${dataUrl}")`;
        paintSw(); paintSample(); msg.replaceChildren();
      } catch{ msg.replaceChildren(note('Bu rasmni ochib bo\'lmadi.', '#d33')); }
    };
    const file = h('input', {type: 'file', accept: 'image/*', style: 'display:none', onchange: () => { const f = file.files?.[0]; file.value = ''; if(f) load(f); }}) as HTMLInputElement;
    const cur = bgImage();
    if(cur) fetch(cur).then((r) => r.blob()).then(load).catch((): void => undefined);
    paintSample();
    sub('Mavzu yaratuvchi',
      note('Sevimli rasmingizni tanlang: Toza undan ranglarni oladi va shaxsiy mavzu yasaydi. Aksent rang (tugmalar, havolalar), sizning xabarlaringiz foni va xohlasangiz chat foni shu rasmdan bo\'ladi. Kunduzi ham, tunda ham o\'qiladigan qilib moslanadi.'),
      prev, row(btn('Rasm tanlash', () => file.click(), true)), file,
      sec('Aksent rang', sw, hint('Rasmdan olingan ranglar. Birini bosing.'), sample),
      sec('',
        check('Fonni ham rangga moslash', 'Ilova foni shu rangga biroz moyil bo\'ladi.', () => tint, (v) => { tint = v; }, 'palette'),
        check('Rasmni chat foni qilish', 'Hamma chatlar foni shu rasm bo\'ladi (sekin «jonlanadi»). Har bir chatga alohida fonni «Chat foni»da tanlaysiz.', () => asBg, (v) => { asBg = v; }, 'gallery')),
      row(btn('Qo\'llash', () => {
        if(!accent) { msg.replaceChildren(note('Avval rasm tanlang.', '#d33')); return; }
        setDsPrefs({on: true, accent: 'custom', custom: {accent, tint}});
        if(asBg && dataUrl) {
          if(setBgImage(dataUrl)) setBgPrefs({def: 'image'});
          else msg.replaceChildren(note('Rasm juda katta: chat foni saqlanmadi, ranglar qo\'llandi.', '#d33'));
        }
        if(!msg.childElementCount) msg.replaceChildren(note('Mavzu qo\'llandi.', '#2a9d4b'));
        haptic('success');
      }, true), btn('Asl holiga qaytarish', () => {
        setDsPrefs({accent: 'ios', custom: undefined});
        if(bgPrefs().def === 'image') setBgPrefs({def: 'none'});
        msg.replaceChildren(note('Asl ranglar qaytdi.', '#2a9d4b'));
      })), msg);
  }

  async function bg() {
    const peer = openPeer();
    let scope: 'all' | 'peer' = peer ? 'peer' : 'all';
    const name = peer ? await peerTitle(String(peer)).catch(() => 'Ochiq chat') : '';
    const grid = h('div', {style: 'display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:10px;margin:10px 0'});
    const file = h('input', {type: 'file', accept: 'image/*', style: 'display:none'}) as HTMLInputElement;
    const msg = h('div');
    const current = (): LiveBgId => scope === 'peer' && peer ? (bgPrefs().peers[String(peer)] || bgPrefs().def) : bgPrefs().def;
    const pick = (id: LiveBgId) => {
      if(id === 'image' && !bgImage()) { file.click(); return; }
      if(scope === 'peer' && peer) setPeerBg(String(peer), id); else setBgPrefs({def: id});
      haptic('select'); paint();
    };
    file.onchange = async() => {
      const f = file.files?.[0]; file.value = '';
      if(!f) return;
      try {
        const bmp = await createImageBitmap(f);
        const k = Math.min(1, 1080 / Math.max(bmp.width, bmp.height));
        const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
        c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height); bmp.close?.();
        if(!setBgImage(c.toDataURL('image/jpeg', 0.78))) { msg.replaceChildren(note('Rasm juda katta, saqlanmadi.', '#d33')); return; }
        pick('image');
      } catch{ msg.replaceChildren(note('Bu rasmni ochib bo\'lmadi.', '#d33')); }
    };
    const paint = () => {
      const sel = current();
      grid.replaceChildren(...LIVE_BGS.map((b) => {
        const tile = h('button', {type: 'button', style: `position:relative;height:128px;border-radius:14px;overflow:hidden;cursor:pointer;padding:0;border:3px solid ${b.id === sel ? 'var(--primary-color)' : 'transparent'};background:var(--secondary-color,#ccc)`}) as HTMLButtonElement;
        if(b.id !== 'none' && (b.id !== 'image' || bgImage())) { const l = bgLayer(b.id, true); l.style.zIndex = '0'; l.style.contain = 'paint'; tile.append(l); }
        tile.append(h('span', {style: 'position:absolute;left:0;right:0;bottom:0;padding:5px 4px;font-size:12px;font-weight:600;color:#fff;background:linear-gradient(transparent,rgba(0,0,0,.55))'}, b.id === 'image' && !bgImage() ? 'Rasm tanlash' : b.name));
        tile.onclick = () => pick(b.id);
        return tile;
      }));
    };
    paint();
    const scopeRow = peer ? sec('Qaysi chatlarga', choice<string>([['peer', name.slice(0, 22) || 'Shu chat'], ['all', 'Hamma chatlar']], () => scope, (v) => { scope = v as any; paint(); }),
      row(btn('Shu chatni umumiy fonga qaytarish', () => { setPeerBg(String(peer), undefined); paint(); }))) : hint('Bitta chatga alohida fon qo\'yish uchun avval o\'sha chatni oching, keyin shu yerga keling.');
    sub('Chat foni',
      note('Jonli fonlar sekin harakatlanadi va aksent rangingizga moslashadi. Batareya tejashda, «Harakatni kamaytirish» yoqilganda yoki kuchsiz telefonda harakat to\'xtaydi (fon qoladi). «Odatiy» — Telegram\'ning o\'z foni.'),
      scopeRow, grid, file, row(btn('O\'z rasmini almashtirish', () => file.click())), msg);
  }

  function widget() {
    sub('Bosh ekran vidjeti',
      note(isPlayApp() || /Android/i.test(navigator.userAgent) ? 'Toza ilovasi (Android) bosh ekranga vidjet qo\'shadi: yangi xabar kelgan chatlar nomlari va soni, hamda tez tugmalar: Qidiruv, Saqlanganlar, Yangi chat, O\'qilmaganlar.' : 'Vidjet Android\'dagi Toza ilovasida bor.'),
      sec('Qanday qo\'shiladi',
        hint('1. Bosh ekranning bo\'sh joyini bosib turing → «Vidjetlar».'),
        hint('2. Ro\'yxatdan «Toza»ni toping va bosh ekranga torting.'),
        hint('Vidjetdagi yangi xabarlar Toza bildirishnomalaridan olinadi: bildirishnomalar yoqilgan bo\'lishi kerak. Chatni o\'qisangiz yoki bildirishnomani yopsangiz, vidjetdan ham ketadi. Xabar matni vidjetda ko\'rsatilmaydi, faqat chat nomi.'),
        hint('Vidjet Toza ilovasining yangi versiyasida keladi (sinov APK yoki Google Play yangilanishi).')));
  }

  function hapticView() {
    const lvl = (): HapticLevel => dsPrefs().haptics ? (dsPrefs().hapLevel ?? 2) : 0;
    const test = (label: string, kind: Parameters<typeof haptic>[0]) => btn(label, () => haptic(kind));
    sub('Tebranish',
      note('Xabar yuborilganda, o\'chirishda, chatni surishda, bosib turganda, reaksiya va kalitlarda yengil tebranish. Android\'da kuchini tanlaysiz; iPhone\'da (iOS 18+) tizimning o\'z yengil tebranishi ishlaydi.'),
      sec('Kuchi', choice<number>([[0, 'O\'chiq'], [1, 'Yengil'], [2, 'O\'rta'], [3, 'Kuchli']], lvl, (v) => { setDsPrefs({haptics: v > 0, hapLevel: (v || 2) as HapticLevel}); if(v) haptic('tap'); })),
      sec('Sinab ko\'rish', row(test('Yuborish', 'tap'), test('Tanlash', 'select'), test('Bajarildi', 'success')), row(test('O\'chirish', 'warning'), test('Bosib turish', 'heavy'), test('Xato', 'error'))));
  }

  return {fast, slow, saver, onehand, theme, bg, widget, haptic: hapticView};
}
