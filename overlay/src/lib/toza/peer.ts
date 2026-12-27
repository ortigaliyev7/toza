// Hozir ochiq turgan chat (tweb'ning o'z hodisasidan). Oldin chat ekranga chiqqan xabarlardan taxmin qilinardi: chatga qaytib kirilganda
// yangi xabar bo'lmasa, «ochiq chat» oldingisi bo'lib qolar, «O'qildi yuborish» va «O'chirilgan: N» noto'g'ri chatga tegishli bo'lardi.
import {hotReloadGuard} from '@lib/solidjs/hotReloadGuardProvider';

let peer = '';
/** Ochiq chat: peerId yoki '' (chat yopiq). */
export const currentPeer = () => peer;

/** Chat almashganda (va birinchi marta) onChange chaqiriladi. appImManager hali tayyor bo'lmasa, biroz kutib qayta uriniladi. */
export function trackPeer(onChange: () => void, tries = 80) {
  const im = (hotReloadGuard as any).appImManager;
  if(!im?.addEventListener) { if(tries > 0) setTimeout(() => trackPeer(onChange, tries - 1), 250); return; }
  const set = (chat: any) => {
    const next = chat?.peerId ? String(chat.peerId) : '';
    if(next === peer) return;
    peer = next;
    onChange();
  };
  im.addEventListener('peer_changed', set);
  set(im.chat);
}
