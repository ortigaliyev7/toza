// «Matnga aylantirish» oynasi (Toza sozlamalari → Qulayliklar): diktovka, ovozli xabarlarni matnga aylantirish yo'li,
// til va shu qurilmada ishlaydigan modelni yuklab olish.
import rootScope from '@lib/rootScope';
import {ensureStyle} from './style';
import {icon} from './icons';
import {LANGS, MODELS} from './stt-core';
import type {SttEngine} from './stt-core';
import {deleteModel, downloadModel, modelReady, setSttPrefs, sttPrefs, trialState} from './stt';
import {dictConflict, dictSupported, resetDictConflict} from './dict';

const h = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, any> = {}, ...kids: (Node | string)[]) => {
  const el = document.createElement(tag);
  const {style, ...rest} = props;
  Object.assign(el, rest);
  if(style) el.setAttribute('style', style);
  kids.forEach((k) => el.append(k));
  return el;
};

export function sttSummary(): string {
  const p = sttPrefs();
  const lang = LANGS.find((l) => l.id === p.lang)!.name;
  return [p.live && dictSupported() ? 'Diktovka' : '', lang, modelReady() ? 'model yuklangan' : ''].filter(Boolean).join(' · ');
}

function sw(label: string, sub: string, get: () => boolean, set: (v: boolean) => void, ic: string, disabled = false) {
  const s = h('span', {className: 'tz-sw'});
  const row = h('div', {className: 'tz-row' + (disabled ? '' : ' tz-click'), role: 'switch', tabIndex: disabled ? -1 : 0},
    h('span', {className: 'tz-ic'}, icon(ic)), h('div', {className: 'tz-tx'}, label, ...(sub ? [h('div', {className: 'tz-sub'}, sub)] : [])), s);
  const paint = () => { const on = get() && !disabled; s.classList.toggle('on', on); row.setAttribute('aria-checked', String(on)); };
  const toggle = () => { if(disabled) return; set(!get()); paint(); };
  row.addEventListener('click', toggle);
  row.addEventListener('keydown', (e) => { if(e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle(); } });
  if(disabled) row.style.opacity = '.55';
  paint();
  return row;
}
const info = (ic: string, label: string, sub: string, extra?: Node) => h('div', {className: 'tz-row'},
  h('span', {className: 'tz-ic tz-soft'}, icon(ic)), h('div', {className: 'tz-tx'}, label, h('div', {className: 'tz-sub'}, sub), ...(extra ? [extra] : [])));

const fmtMb = (b: number) => (b / 1048576).toFixed(b > 100 * 1048576 ? 0 : 1).replace('.', ',') + ' MB';
const downloading = new Map<string, {loaded: number; total: number; promise: Promise<void>}>();

/**
 * `needModel` — ovozli xabarni Telegram aylantirib bermadi (Premium yo'q / bepul urinishlar tugadi): tepada tushuntirish chiqadi.
 * `back` — «Orqaga» bosilganda (Toza sozlamalariga qaytish).
 */
export function openSttSettings(needModel = false, back?: () => void) {
  ensureStyle();
  document.querySelector('.tz-back.tz-stt')?.remove();
  const wrap = h('div', {className: 'tz-back tz-stt'});
  const panel = h('div', {className: 'tz-pop'});
  wrap.append(panel);
  const close = () => { wrap.remove(); window.clearInterval(tick); };
  wrap.addEventListener('mousedown', (e) => { if(e.target === wrap) close(); });
  document.body.append(wrap);

  const premium = !!(rootScope as any).getPremium?.();
  let tick = 0, err = '';

  const render = () => {
    const p = sttPrefs();
    const head = h('div', {className: 'tz-head', style: 'display:flex;align-items:center;gap:8px;'},
      ...(back ? [h('button', {className: 'tz-x', onclick: () => { close(); back(); }, ariaLabel: 'Orqaga'}, icon('back', 20))] : []),
      h('b', {style: 'flex:1'}, 'Matnga aylantirish'),
      h('button', {className: 'tz-x', onclick: close}, '✕'));

    const banner = needModel ? h('div', {className: 'tz-sec tz-stt-banner'},
      h('div', {style: 'padding-top:12px;font-weight:600'}, premium ? 'Telegram bu ovozni matnga aylantira olmadi.' : 'Telegram\'ning bepul urinishlari tugadi (Premium\'siz haftasiga bir nechta).'),
      h('div', {className: 'tz-sub'}, 'Shu qurilmada aylantirish uchun quyidagi modellardan birini bir marta yuklab oling — keyin istalgan ovozli xabarni cheksiz va internetsiz matnga aylantirasiz.')) : null;

    const about = h('div', {className: 'tz-sec'},
      info('mic', 'Diktovka', 'Ovozli xabarni ayting va uni matn sifatida yuboring.'),
      info('chat', 'Ovozli xabarlar', 'Kelgan ovozli xabar yonidagi «→A» tugmasi uni matnga aylantiradi.'),
      info('shield', '100% maxfiy', 'Qurilmadagi model bilan ovoz hech qayerga yuborilmaydi: hammasi shu qurilmada qayta ishlanadi.'));

    const live = h('div', {className: 'tz-sec'},
      sw('Yozib olish paytida matnga aylantirish', dictSupported() ? 'Ovozli xabar o\'rniga matn yuborish imkonini beradi: yozayotganda gapingiz tepada matn bo\'lib chiqadi.' : 'Bu brauzerda nutqni tanish yo\'q (Chrome, Edge yoki Safari kerak).',
        () => sttPrefs().live, (v) => { setSttPrefs({live: v}); if(v) resetDictConflict(); }, 'mic', !dictSupported()),
      sw('Diktovka tugmasi', 'Yozish maydonida 🎙: bosing va gapiring, matn o\'zi yoziladi.', () => sttPrefs().button, (v) => setSttPrefs({button: v}), 'edit', !dictSupported()),
      ...(dictConflict() ? [h('div', {className: 'tz-hint'}, 'Bu telefonda ovozli xabar yozish bilan bir vaqtda ishlamadi, shuning uchun o\'chirib qo\'yildi. Diktovka tugmasi ishlayveradi. ',
        h('a', {href: '#', onclick: (e: Event) => { e.preventDefault(); resetDictConflict(); render(); }}, 'Qayta urinish'))] : []),
      h('div', {className: 'tz-hint'}, 'Diktovkani brauzerning nutqni tanish xizmati bajaradi (o\'zbek tili ham bor, internet kerak).'));

    const langs = h('div', {className: 'tz-sec'}, h('b', {}, 'Til'));
    for(const l of LANGS) {
      const on = p.lang === l.id;
      const r = h('div', {className: 'tz-row tz-click', role: 'radio', tabIndex: 0, ariaChecked: String(on)},
        h('div', {className: 'tz-tx'}, l.name, ...(l.id === 'auto' ? [h('div', {className: 'tz-sub'}, 'Aniq til tanlansa xato kamroq bo\'ladi.')] : [])),
        h('span', {className: 'tz-stt-check', style: on ? '' : 'visibility:hidden'}, icon('check', 22)));
      r.addEventListener('click', () => { setSttPrefs({lang: l.id}); render(); });
      langs.append(r);
    }

    const trial = trialState();
    const engineSub = premium ? 'Telegram Premium: Telegram serverida cheksiz.' :
      trial ? (trial.left > 0 ? `Telegram'da bu hafta yana ${trial.left} ta bepul urinish bor.` : `Telegram'ning bepul urinishlari tugadi${trial.until ? ' — ' + new Date(trial.until * 1000).toLocaleDateString() + ' da yangilanadi' : ''}.`) :
      'Premium\'siz Telegram haftasiga bir nechta ovozni bepul aylantiradi.';
    const engines: [SttEngine, string, string][] = [
      ['auto', 'Avtomatik', 'Avval Telegram (eng aniq), bo\'lmasa shu qurilmada.'],
      ['telegram', 'Faqat Telegram', 'Telegram serveri aylantiradi.'],
      ['device', 'Faqat shu qurilmada', 'Ovoz qurilmadan chiqmaydi. Model kerak.']
    ];
    const eng = h('div', {className: 'tz-sec'}, h('b', {}, 'Kelgan ovozli xabarlar'), h('div', {className: 'tz-sub', style: 'margin-bottom:4px'}, engineSub));
    for(const [id, name, sub] of engines) {
      const on = p.engine === id;
      const r = h('div', {className: 'tz-row tz-click', role: 'radio', tabIndex: 0, ariaChecked: String(on)},
        h('div', {className: 'tz-tx'}, name, h('div', {className: 'tz-sub'}, sub)),
        h('span', {className: 'tz-stt-check', style: on ? '' : 'visibility:hidden'}, icon('check', 22)));
      r.addEventListener('click', () => { setSttPrefs({engine: id}); render(); });
      eng.append(r);
    }

    const models = h('div', {className: 'tz-sec'}, h('b', {}, 'Qurilmadagi model'));
    for(const m of MODELS) {
      const ready = modelReady(m.id), sel = p.model === m.id, dl = downloading.get(m.id);
      const right = dl ? h('span', {className: 'tz-stt-pill tz-stt-prog'}, dl.total ? `${Math.floor(dl.loaded / dl.total * 100)}%` : '…') :
        ready ? h('button', {className: 'tz-stt-pill tz-stt-del', onclick: async(e: Event) => { e.stopPropagation(); await deleteModel(m.id); render(); }}, 'O\'chirish') :
        h('button', {className: 'tz-stt-pill', onclick: (e: Event) => { e.stopPropagation(); start(m.id); }}, 'Yuklab olish');
      const r = h('div', {className: 'tz-row tz-click', role: 'radio', tabIndex: 0, ariaChecked: String(sel)},
        h('span', {className: 'tz-stt-check', style: sel ? '' : 'visibility:hidden'}, icon('check', 22)),
        h('div', {className: 'tz-tx'}, `${m.name} · ${m.size}`, h('div', {className: 'tz-sub'}, dl && dl.total ? `${fmtMb(dl.loaded)} / ${fmtMb(dl.total)}` : (ready ? 'Yuklangan. ' : '') + m.note)),
        right);
      r.addEventListener('click', () => { setSttPrefs({model: m.id}); render(); });
      models.append(r);
    }
    models.append(h('div', {className: 'tz-hint'}, 'Model bir marta yuklanadi va shu brauzerda saqlanadi. Wi-Fi\'da yuklab olish tavsiya etiladi.'));

    const errBox = err ? h('div', {className: 'tz-sec', style: 'color:var(--bd)'}, h('div', {style: 'padding-top:12px'}, err)) : null;
    const scroll = panel.scrollTop;
    panel.replaceChildren(head, ...(errBox ? [errBox] : []), ...(banner ? [banner] : []), ...(needModel ? [models, about] : [about, live, langs, eng, models]));
    panel.scrollTop = scroll;
  };

  const start = (id: string) => {
    if(downloading.has(id)) return;
    const st = {loaded: 0, total: 0, promise: undefined as any};
    st.promise = downloadModel(id, (l, t) => { st.loaded = l; st.total = t; })
      .then(() => { setSttPrefs({model: id as any}); needModel = false; err = ''; })
      .catch((e) => { alertErr(e); })
      .finally(() => { downloading.delete(id); if(wrap.isConnected) render(); });
    downloading.set(id, st);
    render();
  };
  const alertErr = (e: any) => { err = 'Yuklab bo\'lmadi: ' + (e?.message || e) + '. Internetni tekshirib, qayta urinib ko\'ring.'; };

  render();
  tick = window.setInterval(() => { if(!wrap.isConnected) { window.clearInterval(tick); return; } if(downloading.size) render(); }, 500);
}
