import {isBlobKey, type ArchiveStore, type ArchivedMessage} from './core';

// `p` — chat (faqat matn yozuvlarida; ovoz/fayl bo'laklarida yo'q): ochilgan chatning yozuvlarini butun arxivni o'qimasdan olish uchun
type Row = ArchivedMessage & {d: 0 | 1; p?: string};

const DB = 'toza-archive';
const STORE = 'msgs';

const toRow = (m: ArchivedMessage, dirty: boolean): Row => ({...m, d: dirty ? 1 : 0, ...(isBlobKey(m.k) ? {} : {p: m.peerId})});

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 2);
    req.onupgradeneeded = (ev) => {
      const old = ev.oldVersion;
      const s = old < 1 ? req.result.createObjectStore(STORE, {keyPath: 'k'}) : req.transaction!.objectStore(STORE);
      if(old < 1) s.createIndex('d', 'd');
      if(old < 2) {
        // 2-versiya: chat bo'yicha indeks. Eski yozuvlarga `p` bir marta qo'yiladi (fayl bo'laklari o'qilmaydi: kalit bo'yicha o'tkazib yuboriladi)
        s.createIndex('p', 'p');
        if(old >= 1) {
          s.openCursor().onsuccess = (e) => {
            const c = (e.target as IDBRequest<IDBCursorWithValue | null>).result;
            if(!c) return;
            const r = c.value as Row;
            if(!isBlobKey(r.k) && r.p !== r.peerId) c.update({...r, p: r.peerId});
            c.continue();
          };
        }
      }
    };
    // boshqa varaqda yangiroq Toza ochilsa (bazani yangilash kerak): bizniki yopiladi va keyingi so'rovda qayta ochiladi
    req.onsuccess = () => { const db = req.result; db.onversionchange = () => { db.close(); reopen(); }; resolve(db); };
    req.onerror = () => reject(req.error);
  });
}

let reopen = () => {};

const wrap = <T>(r: IDBRequest<T>) => new Promise<T>((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
const strip = ({d, p, ...rest}: Row): ArchivedMessage => rest;

/** Brauzerdagi mahalliy arxiv (IndexedDB). `d`=1 — serverga hali yuklanmagan. */
export class IdbStore implements ArchiveStore {
  private db: Promise<IDBDatabase> | null = null;
  constructor() { const prev = reopen; reopen = () => { prev(); this.db = null; }; }

  private async tx(mode: IDBTransactionMode) {
    this.db ||= open();
    return (await this.db).transaction(STORE, mode).objectStore(STORE);
  }

  async get(k: string) {
    const r = await wrap((await this.tx('readonly')).get(k)) as Row | undefined;
    return r && strip(r);
  }

  async put(m: ArchivedMessage, dirty: boolean) {
    await wrap((await this.tx('readwrite')).put(toRow(m, dirty)));
  }

  async dirty(limit: number) {
    return ((await wrap((await this.tx('readonly')).index('d').getAll(1, limit))) as Row[]).map(strip);
  }

  async clearDirty(items: {k: string; u: number}[]) {
    for(const {k, u} of items) {
      const s = await this.tx('readwrite');
      const r = await wrap(s.get(k)) as Row | undefined;
      if(r && r.u === u) await wrap(s.put({...r, d: 0}));
    }
  }

  /** Bitta chatning matn yozuvlari (ovoz/fayl bo'laklarisiz): chat ochilganda butun arxivni o'qimaslik uchun. */
  async forPeer(peerId: string) {
    return ((await wrap((await this.tx('readonly')).index('p').getAll(peerId))) as Row[]).map(strip);
  }

  /** Xabar yozuvlari. `~` bilan boshlanadigan xizmat yozuvlari (masalan, Tozachi sozlamalari) ro'yxatlarga kirmaydi. */
  async all() {
    return ((await wrap((await this.tx('readonly')).getAll())) as Row[]).filter((r) => !r.k.startsWith('~')).map(strip);
  }

  async remove(keys: string[]) {
    for(const k of keys) await wrap((await this.tx('readwrite')).delete(k));
  }

  async markAllDirty() {
    const s = await this.tx('readwrite');
    const rows = await wrap(s.getAll()) as Row[];
    for(const r of rows) await wrap(s.put({...r, d: 1}));
  }

  async clear() {
    await wrap((await this.tx('readwrite')).clear());
  }
}
