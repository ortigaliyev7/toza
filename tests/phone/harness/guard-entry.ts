// APK va xavfli havola himoyasi sinov sahifasi (guard.html): Toza'ning haqiqiy guard.ts kodi + tweb'ga o'xshash chat pufakchalari.
// Fayl qatori patches/0009 dagi kabi ulangan: load(e) → window.tozaFileGuard(doc, ext, e, proceed). Avto-yuklash — tweb'dagidek
// simulateClickEvent (isTrusted=false). Havolalar: ochilgani (brauzerga o'tgani) `log` ga yoziladi, haqiqatda ochilmaydi.
import {startGuard} from '../../../overlay/src/lib/toza/guard';
import {setFeature} from '../../../overlay/src/lib/toza/features';

const log: [string, any?][] = [];
// window.open: haqiqiy oyna ochilmasin, faqat yozib qo'yamiz (guard.ts asl window.open'ni shu yerdan oladi)
window.open = ((url: any) => { log.push(['open', String(url)]); return null; }) as any;

const inner = document.querySelector('.bubbles-inner')!;
const bubble = (html: string) => { const b = document.createElement('div'); b.className = 'bubble'; b.innerHTML = html; inner.append(b); return b; };
bubble('Salom! Yangiliklar: <a id="l-ok" href="https://kun.uz/news/2026/12/06" target="_blank">https://kun.uz/news/2026/12/06</a>');
bubble('Telegram Premium bepul! Shoshiling: <a id="l-phish" href="https://telegram-premium-gift.xyz/claim" target="_blank">https://telegram-premium-gift.xyz/claim</a>');
bubble('Bu yerni bosing: <a id="l-short" href="https://bit.ly/3xYzAbC" target="_blank">https://bit.ly/3xYzAbC</a>');
bubble('Rasmiy sayt: <a id="l-hidden" href="https://telegrarn-login.ru/auth" target="_blank" onclick="showMaskedAlert(this)">telegram.org</a>');
bubble('Yangi versiya: <a id="l-apk" href="https://files.example.com/Toza_Pro.apk" target="_blank">files.example.com/Toza_Pro.apk</a>');

function docRow(id: string, name: string, size: string) {
  const ext = name.split('.').pop()!.toLowerCase();
  const doc = {_: 'document', id, file_name: name, mime_type: ext === 'apk' ? 'application/vnd.android.package-archive' : 'application/pdf'};
  const b = bubble(`<div class="document ext-${ext}" id="${id}"><div class="document-ico">${ext}</div><div><div class="document-name">${name}</div><div class="document-size">${size}</div></div></div>`);
  const row = b.querySelector<HTMLElement>('.document')!;
  // patches/0009 bilan bir xil: avval Toza tekshiradi, keyin tweb yuklaydi
  const load = (e?: Event) => {
    if((window as any).tozaFileGuard?.(doc, ext, e, (ev: Event) => load(ev))) return;
    log.push(['download', name]);
  };
  row.addEventListener('click', (e) => load(e));
  return row;
}
const apk = docRow('d-apk', 'Tezkor_kredit.apk', '14.2 MB');
docRow('d-pdf', 'Shartnoma.pdf', '320 KB');

// brauzer odatiy havola ochishi o'rniga (target=_blank → yangi oyna) — yozib qo'yamiz
document.addEventListener('click', (e) => {
  const a = (e.target as Element).closest?.('a[href]') as HTMLAnchorElement;
  if(a) { e.preventDefault(); log.push(['nav', a.href]); }
});
(window as any).showMaskedAlert = (a: HTMLAnchorElement) => log.push(['masked', a.href]);

startGuard();

(window as any).__tzGuard = {
  ready: true,
  log,
  /** tweb'ning avto-yuklashi: simulateClickEvent(preloader) — isTrusted=false */
  autoDownload: () => apk.dispatchEvent(new MouseEvent('click', {bubbles: true})),
  setFeature,
  /** tugmali havola (inline keyboard) yoki safeWindowOpen */
  openUrl: (u: string) => window.open(u, '_blank')
};
