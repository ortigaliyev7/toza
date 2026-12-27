// Ulanish sahifasi: Toza'ning haqiqiy yo'l tanlovchisi (route.ts, netwatch.ts), qo'ng'iroq serveri (call-net.ts) va ochiq chat kuzatuvi (peer.ts).
// WebSocket, /toza-relays.json va /turn.json ni sinov soxtalashtiradi (specs/net.spec.ts).
import {currentRoute} from '../../../overlay/src/lib/toza/route';
import {refreshTurn, tozaIceServers} from '../../../overlay/src/lib/toza/call-net';
import {currentPeer, trackPeer} from '../../../overlay/src/lib/toza/peer';
import rootScope from './stubs/rootScope';

// tweb'dagi appImManager: chat almashsa `peer_changed` yuboradi
const subs: ((chat: any) => void)[] = [];
const appImManager = {chat: {peerId: 100} as any, addEventListener: (name: string, fn: (chat: any) => void) => { if(name === 'peer_changed') subs.push(fn); }};
const peers: string[] = [];
(window as any).__net = {
  currentRoute, refreshTurn, tozaIceServers, rootScope, currentPeer, peers,
  startPeer: () => { trackPeer(() => peers.push(currentPeer())); setTimeout(() => { (window as any).__tz = {appImManager}; }, 400); },
  openChat: (peerId?: number) => { appImManager.chat = {peerId}; subs.forEach((f) => f(appImManager.chat)); },
  ready: true
};
document.getElementById('route')!.textContent = currentRoute() || 'to\'g\'ridan';
