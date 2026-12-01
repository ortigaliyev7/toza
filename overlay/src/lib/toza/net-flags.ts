// Toza ko'prigi, tweb ishchi (worker) tomonida: import yo'q. Yoqilganda Telegram'ga ulanish ko'prik orqali boradi
// (wss://<ko'prik>/tzws/<host>/apiws -> nginx -> wss://<host>.web.telegram.org/apiws). Ishchi localStorage'ni o'qiy olmaydi:
// sahifa uni ishchi manziliga `tzb=<qiymat>` qilib qo'shadi (patches/0005, 0006: setWorkerProxy). Ishchisiz rejimda localStorage'dan.
// Qiymat: '1' — Toza serverining o'zi; 'wss://host[:port]' — egasi qo'shgan zaxira ko'prik (toza-relays.json, route.ts).
export const tozaNet = {bridge: ''};
try {
  const loc = (self as any).location as Location;
  let v = new URLSearchParams(loc.search).get('tzb') || '';
  if(!v && typeof localStorage !== 'undefined') v = localStorage.getItem('toza_bridge') || '';
  if(v === '1') tozaNet.bridge = (loc.protocol === 'http:' ? 'ws://' : 'wss://') + loc.host;
  else if(/^wss:\/\/[a-z0-9.-]+(:\d{1,5})?$/i.test(v)) tozaNet.bridge = v.toLowerCase();
} catch{ /* manzil yo'q */ }
