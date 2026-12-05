// tweb'dagi rootScope o'rniga: hodisalar ro'yxatga yoziladi (sinov tekshiradi), Premium yo'q, Telegram serveri «Premium kerak» deydi.
type Fn = (d: any) => void;
const listeners = new Map<string, Set<Fn>>();
const events: [string, any][] = [];
(window as any).__tzEvents = events;
const rootScope = {
  addEventListener(name: string, fn: Fn) { if(!listeners.has(name)) listeners.set(name, new Set()); listeners.get(name)!.add(fn); },
  removeEventListener(name: string, fn: Fn) { listeners.get(name)?.delete(fn); },
  dispatchEvent(name: string, data?: any) { events.push([name, data]); listeners.get(name)?.forEach((f) => f(data)); },
  getPremium: () => false,
  myId: 1,
  managers: {
    appMessagesManager: {
      transcribeAudio: async(): Promise<never> => { throw {type: 'PREMIUM_ACCOUNT_REQUIRED'}; },
      getDialogOnly: async(peerId: number) => ({peerId, folder_id: 0}),
      editPeerFolders: async(peerIds: number[], folderId: number) => { calls.push(['editPeerFolders', peerIds, folderId]); }
    },
    apiUpdatesManager: {forceGetDifference: async() => { calls.push(['forceGetDifference']); }},
    apiManager: {getBaseDcId: async() => 2},
    dialogsStorage: {getFolderUnreadCount: async() => ({unreadUnmutedCount: 3})}
  }
};
const calls: any[] = ((window as any).__tzCalls ||= []);
(window as any).__tzRoot = rootScope;
export default rootScope;
