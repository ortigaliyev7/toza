// Video yuklanish sinov sahifasi (vidload.html): Toza'ning haqiqiy vidload.ts moduli, tweb ko'rish oynasi o'rnida oddiy <video>.
// Video manzili `stream/…` (tweb oqimi kabi); sinov uni sekin, bo'lib-bo'lib beradi (specs/vidload.spec.ts).
import {startVidLoad} from '../../../overlay/src/lib/toza/vidload';
import {ringLabel} from '../../../overlay/src/lib/toza/vidload-core';

startVidLoad();
const video = document.querySelector('video')!;
const ring = document.querySelector<HTMLElement>('.preloader-container')!;
(window as any).__tzVid = {
  ready: true,
  play(src = 'stream/sinov.mp4') { video.src = src; return video.play().catch((): void => undefined); },
  // patches/0009 dagidek: tweb yuklash halqasi foizi
  ring(done: number, total: number) { const l = ringLabel(done, total); if(l) ring.dataset.tzPct = l; else delete ring.dataset.tzPct; }
};
