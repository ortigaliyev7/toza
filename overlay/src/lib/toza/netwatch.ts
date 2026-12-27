// Ulanish kuzatuvchisi: yo'l «ochiq» ko'rinib, aslida ishlamayotganini tweb'ning ulanish holatidan biladi (route.ts boshlaydi,
// kirish oynasida ham ishlaydi). Shunday bo'lsa route.ts boshqa yo'lni tanlaydi: to'g'ridan -> ko'prik yoki ko'prik -> boshqa ko'prik.
import rootScope from '@lib/rootScope';
import {RouteWatch} from './net-core';

const TICK = 2000, COOLDOWN = 60000;

let started = false;
export function startNetWatch(onBroken: () => unknown) {
  if(started) return;
  started = true;
  const w = new RouteWatch();
  const st = new Map<number, number>();                        // DC -> holat (0 — ulangan)
  let base = 2, quiet = 0;
  const mgr = (rootScope as any).managers;
  const seen = (s: any) => { if(s && !s.isFileNetworker && typeof s.dcId === 'number') st.set(s.dcId, s.status); };
  Promise.resolve(mgr?.apiManager?.getBaseDcId?.()).then((dc: number) => { if(dc) base = dc; }).catch((): void => undefined);
  Promise.resolve(mgr?.rootScope?.getConnectionStatus?.()).then((all: any) => { for(const s of Object.values(all || {})) if(!st.has((s as any)?.dcId)) seen(s); }).catch((): void => undefined);
  const check = () => {
    const now = Date.now();
    // holat hali ma'lum emas (hech narsa so'ralmagan): ulangan deb hisoblaymiz
    const broken = w.push(now, (st.get(base) ?? 0) === 0, navigator.onLine && !document.hidden && now > quiet);
    if(broken) { quiet = now + COOLDOWN; onBroken(); }
  };
  rootScope.addEventListener('connection_status_change' as any, (s: any) => { seen(s); check(); });
  window.setInterval(check, TICK);
}
